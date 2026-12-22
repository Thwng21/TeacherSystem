import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { BlobStore, createBlobStores, LocalBlobStore } from './blob-store';

const IMAGE_TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

export interface StorageCheck {
  kind: BlobStore['kind'];
  total: number;
  /** Đã nằm trong kho chính */
  stored: number;
  /** Chỉ còn trên đĩa máy chủ, cần chuyển lên đám mây */
  localOnly: number;
  /** Số tệp vừa chuyển trong lượt này */
  moved: number;
  /** Mất hẳn nội dung (chỉ còn tên trong database); tối đa 50 tệp gần nhất */
  missing: { id: string; name: string; createdAt: Date }[];
  missingCount: number;
}

/**
 * Tệp tải lên: nội dung ở kho tệp (Supabase Storage nếu đã cấu hình, không thì đĩa STORAGE_DIR), metadata ở bảng files.
 * Tên tệp trong kho là UUID — không dùng tên gốc do người dùng gửi.
 * Khi dùng Supabase, tệp cũ còn trên đĩa vẫn đọc được cho tới khi quản trị chuyển hết lên đám mây.
 */
@Injectable()
export class StorageService {
  private readonly log = new Logger(StorageService.name);
  readonly primary: BlobStore;
  private readonly local: LocalBlobStore;

  constructor(private readonly prisma: PrismaService) {
    const s = createBlobStores();
    this.primary = s.primary;
    this.local = s.local;
  }

  private fail(e: unknown): never {
    this.log.error(`Kho tệp lỗi: ${String(e)}`);
    throw new ServiceUnavailableException('Kho lưu tệp đang gặp sự cố, thầy cô thử lại sau ít phút');
  }

  private async read(key: string): Promise<Buffer | null> {
    try {
      const b = await this.primary.get(key);
      if (b || this.primary === this.local) return b;
      return await this.local.get(key);
    } catch (e) {
      this.fail(e);
    }
  }

  /** Ảnh minh họa đề: kiểm tra chữ ký file thật (không tin đuôi/MIME do trình duyệt gửi), lưu dưới thư mục img/. */
  async saveImage(file: Express.Multer.File, ownerId: string, maxBytes: number) {
    const b = file.buffer;
    const kind =
      b.length > 8 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG'
        ? '.png'
        : b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
          ? '.jpg'
          : b.length > 6 && b.toString('ascii', 0, 4) === 'GIF8'
            ? '.gif'
            : b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'
              ? '.webp'
              : null;
    if (!kind) throw new BadRequestException('Chỉ nhận ảnh PNG, JPG, GIF hoặc WEBP');
    const name = (file.originalname || 'anh').replace(/\.[^.]*$/, '') + kind;
    return this.save({ ...file, originalname: name }, ownerId, [kind], maxBytes, 'img/');
  }

  /** Đọc nguyên ảnh đề (chỉ thư mục img/) vào bộ nhớ — dùng khi dựng PDF phía máy chủ. */
  async readImage(fileId: string): Promise<{ buffer: Buffer; type: string }> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f || !f.storageKey.startsWith('img/')) throw new NotFoundException('Không tìm thấy ảnh');
    const buffer = await this.read(f.storageKey);
    if (!buffer) throw new NotFoundException('Ảnh không còn trên máy chủ');
    return { buffer, type: IMAGE_TYPES[extname(f.storageKey)] ?? 'application/octet-stream' };
  }

  async streamImage(fileId: string): Promise<StreamableFile> {
    const { buffer, type } = await this.readImage(fileId);
    return new StreamableFile(buffer, { type, disposition: 'inline', length: buffer.length });
  }

  async save(file: Express.Multer.File, ownerId: string | null, allowedExt: readonly string[], maxBytes: number, prefix = '') {
    const ext = extname(file.originalname || '').toLowerCase();
    if (!allowedExt.includes(ext)) throw new BadRequestException(`Chỉ nhận file: ${allowedExt.join(', ')}`);
    if (file.size > maxBytes) throw new BadRequestException(`File quá lớn (tối đa ${Math.round(maxBytes / 1024 / 1024)} MB)`);
    if (!file.size) throw new BadRequestException('File rỗng');
    const now = new Date();
    const key = `${prefix}${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}${ext}`;
    await this.primary.put(key, file.buffer, prefix === 'img/' ? IMAGE_TYPES[ext] : undefined).catch((e: unknown) => this.fail(e));
    // Tên gốc: chuẩn hóa UTF-8 (multer đọc header dạng latin1)
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\\/\0]/g, '_').slice(0, 255);
    try {
      return await this.prisma.fileObject.create({
        data: {
          ownerId,
          storageKey: key,
          originalName: name,
          mimeType: (file.mimetype || 'application/octet-stream').slice(0, 120),
          sizeBytes: file.size,
          sha256: createHash('sha256').update(file.buffer).digest('hex'),
        },
      });
    } catch (e) {
      // Không ghi được database → bỏ luôn nội dung, tránh tệp mồ côi chiếm dung lượng
      await this.primary.remove(key).catch(() => undefined);
      throw e;
    }
  }

  async stream(fileId: string): Promise<StreamableFile> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f) throw new NotFoundException('Không tìm thấy file');
    const buffer = await this.read(f.storageKey);
    if (!buffer) throw new NotFoundException('File không còn trên máy chủ');
    const ascii = f.originalName.replace(/[^\w.-]/g, '_');
    return new StreamableFile(buffer, {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
      length: buffer.length,
    });
  }

  async remove(fileId: string | null | undefined): Promise<void> {
    if (!fileId) return;
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f) return;
    await this.prisma.fileObject.delete({ where: { id: fileId } });
    await this.primary.remove(f.storageKey).catch((e: unknown) => this.log.warn(`Chưa xoá được ${f.storageKey}: ${String(e)}`));
    if (this.primary !== this.local) await this.local.remove(f.storageKey).catch(() => undefined);
  }

  // ───────────────────────── Quản trị kho tệp ─────────────────────────

  /**
   * Đối chiếu bảng files với kho tệp. `migrate` = chép các tệp chỉ còn trên đĩa lên đám mây
   * (không xoá bản trên đĩa; chạy lại nhiều lần vẫn an toàn).
   */
  async check(migrate = false): Promise<StorageCheck> {
    const files = await this.prisma.fileObject.findMany({
      select: { id: true, storageKey: true, originalName: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    try {
      // Liệt kê theo thư mục thay vì hỏi từng tệp
      const have = new Set<string>();
      for (const d of new Set(files.map((f) => f.storageKey.slice(0, f.storageKey.lastIndexOf('/'))))) for (const b of await this.primary.list(d)) have.add(b.key);
      let stored = 0;
      let localOnly = 0;
      let moved = 0;
      const missing: StorageCheck['missing'] = [];
      for (const f of files) {
        if (have.has(f.storageKey)) {
          stored++;
          continue;
        }
        const data = this.primary === this.local ? null : await this.local.get(f.storageKey);
        if (!data) missing.push({ id: f.id, name: f.originalName, createdAt: f.createdAt });
        else if (!migrate) localOnly++;
        else {
          await this.primary.put(f.storageKey, data, IMAGE_TYPES[extname(f.storageKey)]);
          moved++;
          stored++;
        }
      }
      return { kind: this.primary.kind, total: files.length, stored, localOnly, moved, missing: missing.slice(0, 50), missingCount: missing.length };
    } catch (e) {
      this.fail(e);
    }
  }
}

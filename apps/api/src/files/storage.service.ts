import { BadRequestException, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Lưu file tải lên vào đĩa cục bộ (STORAGE_DIR, mặc định ./uploads) + metadata ở bảng files.
 * Tên file trên đĩa là UUID — không dùng tên gốc do người dùng gửi.
 */
@Injectable()
export class StorageService {
  private readonly root = resolve(process.env.STORAGE_DIR || 'uploads');

  constructor(private readonly prisma: PrismaService) {}

  private pathOf(key: string): string {
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root + sep)) throw new BadRequestException('Đường dẫn file không hợp lệ');
    return p;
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
    const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }[extname(f.storageKey)] ?? 'application/octet-stream';
    return { buffer: await readFile(this.pathOf(f.storageKey)), type };
  }

  async streamImage(fileId: string): Promise<StreamableFile> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f || !f.storageKey.startsWith('img/')) throw new NotFoundException('Không tìm thấy ảnh');
    const full = this.pathOf(f.storageKey);
    try {
      await stat(full);
    } catch {
      throw new NotFoundException('Ảnh không còn trên máy chủ');
    }
    const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }[extname(f.storageKey)] ?? 'application/octet-stream';
    return new StreamableFile(createReadStream(full), { type, disposition: 'inline', length: f.sizeBytes });
  }

  async save(file: Express.Multer.File, ownerId: string | null, allowedExt: readonly string[], maxBytes: number, prefix = '') {
    const ext = extname(file.originalname || '').toLowerCase();
    if (!allowedExt.includes(ext)) throw new BadRequestException(`Chỉ nhận file: ${allowedExt.join(', ')}`);
    if (file.size > maxBytes) throw new BadRequestException(`File quá lớn (tối đa ${Math.round(maxBytes / 1024 / 1024)} MB)`);
    if (!file.size) throw new BadRequestException('File rỗng');
    const now = new Date();
    const key = `${prefix}${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}${ext}`;
    const full = this.pathOf(key);
    await mkdir(join(full, '..'), { recursive: true });
    await writeFile(full, file.buffer);
    // Tên gốc: chuẩn hóa UTF-8 (multer đọc header dạng latin1)
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\\/\0]/g, '_').slice(0, 255);
    return this.prisma.fileObject.create({
      data: {
        ownerId,
        storageKey: key,
        originalName: name,
        mimeType: (file.mimetype || 'application/octet-stream').slice(0, 120),
        sizeBytes: file.size,
        sha256: createHash('sha256').update(file.buffer).digest('hex'),
      },
    });
  }

  async stream(fileId: string): Promise<StreamableFile> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f) throw new NotFoundException('Không tìm thấy file');
    const full = this.pathOf(f.storageKey);
    try {
      await stat(full);
    } catch {
      throw new NotFoundException('File không còn trên máy chủ');
    }
    const ascii = f.originalName.replace(/[^\w.-]/g, '_');
    return new StreamableFile(createReadStream(full), {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
      length: f.sizeBytes,
    });
  }

  async remove(fileId: string | null | undefined): Promise<void> {
    if (!fileId) return;
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f) return;
    await this.prisma.fileObject.delete({ where: { id: fileId } });
    await unlink(this.pathOf(f.storageKey)).catch(() => undefined);
  }
}

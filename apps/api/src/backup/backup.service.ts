import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, StreamableFile } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { StorageService } from '../files/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { dumpDatabase, verifyBackup } from './backup-core';

const HOUR = 3600 * 1000;
const FOLDER = 'backups';
const NAME = /^teacheros-(\d{8})-(\d{6})\.ndjson\.gz$/;
/** Giữ 14 bản mới nhất. */
export const BACKUP_KEEP = 14;

export interface BackupItem {
  name: string;
  size: number;
  createdAt: Date;
}

export function backupName(d: Date): string {
  const s = d.toISOString().replace(/[-:]/g, '');
  return `teacheros-${s.slice(0, 8)}-${s.slice(9, 15)}.ndjson.gz`;
}

export function backupDate(name: string): Date | null {
  const m = NAME.exec(name);
  if (!m) return null;
  const [, d, t] = m;
  return new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4)}Z`);
}

/**
 * Sao lưu database vào kho tệp mỗi 24 giờ. Máy chủ miễn phí hay ngủ nên không hẹn giờ cố định:
 * mỗi lần khởi động và mỗi giờ sẽ xem bản mới nhất đã quá 24 giờ chưa.
 */
@Injectable()
export class BackupService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(BackupService.name);
  private timers: NodeJS.Timeout[] = [];
  private running = false;
  private lastError: { at: string; message: string } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Tự chạy chỉ trên máy chủ thật có kho đám mây; máy đang lập trình không tự chép dữ liệu học sinh về đĩa. */
  get automatic(): boolean {
    return this.config.nodeEnv === 'production' && this.storage.primary.kind === 'supabase';
  }

  onModuleInit() {
    if (!this.automatic) return;
    const tick = () => void this.runIfDue().catch(() => undefined);
    this.timers = [setTimeout(tick, 3 * 60_000), setInterval(tick, HOUR)];
    this.timers.forEach((t) => t.unref());
  }

  onModuleDestroy() {
    this.timers.forEach((t) => clearTimeout(t));
  }

  async runIfDue(now = new Date()): Promise<boolean> {
    try {
      const newest = (await this.list())[0];
      if (newest && now.getTime() - newest.createdAt.getTime() < 24 * HOUR) return false;
    } catch (e) {
      this.remember(e);
      return false;
    }
    await this.create(now);
    return true;
  }

  private remember(e: unknown) {
    this.lastError = { at: new Date().toISOString(), message: (e instanceof Error ? e.message : String(e)).slice(0, 300) };
    this.log.error(`Sao lưu lỗi: ${this.lastError.message}`);
  }

  async list(): Promise<BackupItem[]> {
    return (await this.storage.primary.list(FOLDER))
      .flatMap((b) => {
        const name = b.key.slice(FOLDER.length + 1);
        const createdAt = backupDate(name);
        return createdAt ? [{ name, size: b.size, createdAt }] : [];
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async status() {
    return { items: await this.list(), automatic: this.automatic, storage: this.storage.primary.kind, keep: BACKUP_KEEP, running: this.running, lastError: this.lastError };
  }

  async create(now = new Date()): Promise<BackupItem & { rows: number }> {
    if (this.running) throw new ConflictException('Đang có một lượt sao lưu chạy, vui lòng đợi');
    this.running = true;
    try {
      const { data, counts } = await this.prisma.$transaction((tx) => dumpDatabase(tx, now), { isolationLevel: 'RepeatableRead', timeout: 10 * 60_000, maxWait: 30_000 });
      const name = backupName(now);
      const key = `${FOLDER}/${name}`;
      await this.storage.primary.put(key, data, 'application/gzip');
      // Đọc lại từ kho và kiểm tra trọn vẹn trước khi coi là thành công (và trước khi xoá bản cũ)
      const back = await this.storage.primary.get(key);
      if (!back) throw new Error('Không đọc lại được bản sao lưu vừa ghi');
      await verifyBackup(back);
      for (const old of (await this.list()).slice(BACKUP_KEEP)) await this.storage.primary.remove(`${FOLDER}/${old.name}`);
      this.lastError = null;
      const rows = Object.values(counts).reduce((a, b) => a + b, 0);
      this.log.log(`Đã sao lưu ${rows} dòng → ${name} (${data.length} byte)`);
      return { name, size: data.length, createdAt: now, rows };
    } catch (e) {
      this.remember(e);
      throw e;
    } finally {
      this.running = false;
    }
  }

  private async load(name: string): Promise<Buffer> {
    if (!NAME.test(name)) throw new BadRequestException('Tên bản sao lưu không hợp lệ');
    const data = await this.storage.primary.get(`${FOLDER}/${name}`);
    if (!data) throw new NotFoundException('Không tìm thấy bản sao lưu');
    return data;
  }

  async verify(name: string) {
    const data = await this.load(name);
    try {
      const { header, counts } = await verifyBackup(data);
      return { ok: true as const, createdAt: header.createdAt, migration: header.migration, rows: Object.values(counts).reduce((a, b) => a + b, 0) };
    } catch (e) {
      return { ok: false as const, message: (e as Error).message };
    }
  }

  async download(name: string): Promise<StreamableFile> {
    const data = await this.load(name);
    return new StreamableFile(data, { type: 'application/gzip', disposition: `attachment; filename="${name}"`, length: data.length });
  }
}

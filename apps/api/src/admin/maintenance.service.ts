import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

export interface CleanupResult {
  auditLogs: number;
  refreshTokens: number;
  resetTokens: number;
  ranAt: string;
}

/**
 * Dọn dữ liệu hết hạn để database gọn nhẹ:
 *  - nhật ký hoạt động cũ hơn AUDIT_RETENTION_DAYS ngày (mặc định 2),
 *  - phiên đăng nhập (refresh token) và mã đặt lại mật khẩu đã hết hạn hơn 1 ngày.
 * Chạy 1 phút sau khi máy chủ khởi động rồi cứ 6 giờ một lần (Render Free ngủ khi rảnh → lần khởi động nào cũng dọn).
 */
@Injectable()
export class MaintenanceService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(MaintenanceService.name);
  private timers: NodeJS.Timeout[] = [];
  private running: Promise<CleanupResult> | null = null;
  last: CleanupResult | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    if (this.config.nodeEnv === 'test') return;
    const run = () => void this.cleanup().catch((e: unknown) => this.log.error(`Dọn dữ liệu lỗi: ${String(e)}`));
    const first = setTimeout(run, 60_000);
    const every = setInterval(run, 6 * HOUR);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy() {
    this.timers.forEach((t) => clearTimeout(t));
  }

  get retentionDays() {
    return this.config.auditRetentionDays;
  }

  /** Chạy dọn ngay (gộp nếu đang chạy dở). */
  cleanup(): Promise<CleanupResult> {
    this.running ??= this.doCleanup().finally(() => (this.running = null));
    return this.running;
  }

  private async doCleanup(): Promise<CleanupResult> {
    const now = Date.now();
    const auditBefore = new Date(now - this.config.auditRetentionDays * DAY);
    const expiredBefore = new Date(now - DAY);
    const [audit, refresh, reset] = await this.prisma.$transaction([
      this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: auditBefore } } }),
      this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: expiredBefore } } }),
      this.prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: expiredBefore } } }),
    ]);
    this.last = { auditLogs: audit.count, refreshTokens: refresh.count, resetTokens: reset.count, ranAt: new Date().toISOString() };
    if (audit.count || refresh.count || reset.count) {
      this.log.log(`Đã dọn: ${audit.count} nhật ký, ${refresh.count} phiên hết hạn, ${reset.count} mã đặt lại mật khẩu`);
    }
    return this.last;
  }
}

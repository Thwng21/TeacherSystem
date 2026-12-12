import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app-config';

/**
 * Gửi email đặt lại mật khẩu.
 * Phase 1: chưa tích hợp SMTP. Khi SMTP_URL trống và KHÔNG phải production, link được ghi ra log
 * server để giáo viên tự lấy (môi trường dev). Ở production thiếu SMTP → ghi cảnh báo, không lộ link.
 * Phase 6: thay bằng transport SMTP thật (nodemailer) — giao diện hàm giữ nguyên.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get isConfigured(): boolean {
    return Boolean(this.config.smtpUrl);
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    if (!this.config.smtpUrl) {
      if (this.config.nodeEnv !== 'production') {
        this.logger.warn(`[DEV] Chưa cấu hình SMTP. Link đặt lại mật khẩu cho ${to}: ${resetUrl}`);
      } else {
        this.logger.error('Chưa cấu hình SMTP_URL — không thể gửi email đặt lại mật khẩu');
      }
      return;
    }
    // SMTP transport sẽ được thêm ở Phase 6.
    this.logger.error('SMTP_URL đã cấu hình nhưng transport SMTP chưa được triển khai (Phase 6)');
  }
}

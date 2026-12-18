/**
 * Đọc & kiểm tra biến môi trường một lần khi khởi động. Thiếu cấu hình bắt buộc → dừng ngay,
 * không chạy với giá trị mặc định nguy hiểm.
 */
export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  webOrigin: string;
  jwtAccessSecret: string;
  jwtAccessTtlSeconds: number;
  refreshTokenTtlDays: number;
  cookieSecure: boolean;
  trustProxy: string;
  swaggerEnabled: boolean;
  loginMaxFailedAttempts: number;
  loginLockMinutes: number;
  /** Cho phép giáo viên tự đăng ký tại /register. */
  registrationEnabled: boolean;
  /** true: tài khoản tự đăng ký (trừ tài khoản đầu tiên) phải chờ quản trị duyệt. Mặc định false = dùng ngay. */
  registrationRequiresApproval: boolean;
  /** Mã thiết lập bắt buộc khi tạo tài khoản quản trị ở trang đăng ký quản trị. Không đặt → tắt chức năng đó. */
  adminSetupKey: string | null;
  /** Nhật ký hoạt động cũ hơn số ngày này bị xoá tự động (AUDIT_RETENTION_DAYS, mặc định 2). */
  auditRetentionDays: number;
  smtpUrl: string | null;
  mailFrom: string;
  /** Trợ lý AI (Claude). Không có ANTHROPIC_API_KEY → tắt. */
  ai: { enabled: boolean; model: string; dailyRequestsPerUser: number; monthlyBudgetUsd: number };
}

function int(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Biến môi trường ${name} phải là số nguyên dương`);
  return n;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes'].includes(value.toLowerCase());
}

function adminKey(value: string | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  // Không làm sập máy chủ vì mã quá ngắn — chỉ tắt trang tạo quản trị và cảnh báo.
  if (v.length < 8) {
    console.warn('[TeacherOS] ADMIN_SETUP_KEY quá ngắn (cần ít nhất 8 ký tự) — trang tạo quản trị đang tắt.');
    return null;
  }
  return v;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const errors: string[] = [];
  const nodeEnv = (env.NODE_ENV ?? 'development') as AppConfig['nodeEnv'];
  if (!['development', 'test', 'production'].includes(nodeEnv)) errors.push('NODE_ENV không hợp lệ');

  const databaseUrl = env.DATABASE_URL ?? '';
  if (!databaseUrl.startsWith('postgres')) errors.push('DATABASE_URL phải là chuỗi kết nối PostgreSQL');

  const jwtAccessSecret = env.JWT_ACCESS_SECRET ?? '';
  if (jwtAccessSecret.length < 32) errors.push('JWT_ACCESS_SECRET phải dài tối thiểu 32 ký tự');
  if (nodeEnv === 'production' && jwtAccessSecret.startsWith('change-me')) {
    errors.push('JWT_ACCESS_SECRET đang dùng giá trị mẫu');
  }

  if (errors.length) {
    throw new Error(`Cấu hình không hợp lệ:\n - ${errors.join('\n - ')}`);
  }

  return {
    nodeEnv,
    port: int(env.PORT, 4000, 'PORT'),
    databaseUrl,
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:3000',
    jwtAccessSecret,
    jwtAccessTtlSeconds: int(env.JWT_ACCESS_TTL_SECONDS, 900, 'JWT_ACCESS_TTL_SECONDS'),
    refreshTokenTtlDays: int(env.REFRESH_TOKEN_TTL_DAYS, 7, 'REFRESH_TOKEN_TTL_DAYS'),
    cookieSecure: bool(env.COOKIE_SECURE, nodeEnv === 'production'),
    trustProxy: env.TRUST_PROXY ?? 'loopback',
    swaggerEnabled: bool(env.SWAGGER_ENABLED, nodeEnv !== 'production'),
    loginMaxFailedAttempts: int(env.LOGIN_MAX_FAILED_ATTEMPTS, 5, 'LOGIN_MAX_FAILED_ATTEMPTS'),
    loginLockMinutes: int(env.LOGIN_LOCK_MINUTES, 15, 'LOGIN_LOCK_MINUTES'),
    registrationEnabled: bool(env.REGISTRATION_ENABLED, true),
    // Production: mặc định phải chờ quản trị duyệt → người lạ trên Internet không tự tạo tài khoản giáo viên (và dùng AI) được.
    registrationRequiresApproval: bool(env.REGISTRATION_REQUIRES_APPROVAL, nodeEnv === 'production'),
    adminSetupKey: adminKey(env.ADMIN_SETUP_KEY),
    auditRetentionDays: int(env.AUDIT_RETENTION_DAYS, 2, 'AUDIT_RETENTION_DAYS'),
    smtpUrl: env.SMTP_URL ? env.SMTP_URL : null,
    mailFrom: env.MAIL_FROM ?? 'TeacherOS <no-reply@localhost>',
    ai: {
      enabled: bool(env.AI_ENABLED, true) && !!(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN),
      model: env.AI_MODEL || 'claude-opus-5-5',
      dailyRequestsPerUser: int(env.AI_DAILY_REQUESTS_PER_USER, 60, 'AI_DAILY_REQUESTS_PER_USER'),
      monthlyBudgetUsd: int(env.AI_MONTHLY_BUDGET_USD, 20, 'AI_MONTHLY_BUDGET_USD'),
    },
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');

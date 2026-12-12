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
  smtpUrl: string | null;
  mailFrom: string;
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
    registrationRequiresApproval: bool(env.REGISTRATION_REQUIRES_APPROVAL, false),
    smtpUrl: env.SMTP_URL ? env.SMTP_URL : null,
    mailFrom: env.MAIL_FROM ?? 'TeacherOS <no-reply@localhost>',
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');

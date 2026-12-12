import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { APP_CONFIG, AppConfig } from '../config/app-config';

export const REFRESH_COOKIE = 'tos_rt';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  get accessTtlSeconds(): number {
    return this.config.jwtAccessTtlSeconds;
  }

  get refreshTtlMs(): number {
    return this.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000;
  }

  /** Access token chỉ chứa `sub` + loại; vai trò luôn được nạp lại từ DB. */
  signAccess(userId: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, typ: 'access' },
      { secret: this.config.jwtAccessSecret, expiresIn: this.config.jwtAccessTtlSeconds, algorithm: 'HS256' },
    );
  }

  /** Token opaque ngẫu nhiên 384-bit; DB chỉ lưu hash. */
  generateOpaqueToken(): { token: string; hash: string } {
    const token = randomBytes(48).toString('base64url');
    return { token, hash: TokenService.hash(token) };
  }

  static hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}

import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { RoleCode } from '@prisma/client';
import type { Request } from 'express';
import type { AuthUser, RequestMeta } from '../types/auth-user';

export const IS_PUBLIC_KEY = 'isPublic';
/** Route không cần access token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Chỉ cho phép các vai trò được liệt kê (OR). */
export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);

export const ALLOW_PENDING_PASSWORD_KEY = 'allowPendingPassword';
/** Route vẫn được gọi khi tài khoản đang bị yêu cầu đổi mật khẩu (me, change-password, logout). */
export const AllowPendingPasswordChange = () => SetMetadata(ALLOW_PENDING_PASSWORD_KEY, true);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<Request & { user: AuthUser }>();
  return req.user;
});

export const ReqMeta = createParamDecorator((_data: unknown, ctx: ExecutionContext): RequestMeta => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const ua = req.headers['user-agent'];
  return { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua.slice(0, 255) : null };
});

import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { APP_CONFIG, AppConfig } from '../../config/app-config';
import { PrismaService } from '../../prisma/prisma.service';
import { ALLOW_PENDING_PASSWORD_KEY, IS_PUBLIC_KEY } from '../decorators';
import type { AuthUser } from '../types/auth-user';

interface AccessPayload {
  sub: string;
  typ: 'access';
  iat: number;
  exp: number;
}

/**
 * Xác thực access token và NẠP LẠI người dùng từ DB ở mỗi request.
 * Vai trò không lấy từ token/frontend → tài khoản bị khóa, ngừng kích hoạt, hoặc bị đổi
 * vai trò mất quyền ngay lập tức.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Bạn cần đăng nhập');

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(header.slice(7), {
        secret: this.config.jwtAccessSecret,
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }
    if (payload.typ !== 'access') throw new UnauthorizedException('Token không hợp lệ');

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: {
        id: true,
        status: true,
        lockedUntil: true,
        mustChangePassword: true,
        passwordChangedAt: true,
        roles: { select: { role: { select: { code: true } } } },
        teacher: { select: { id: true, schoolId: true, deletedAt: true } },
        student: { select: { id: true, schoolId: true, deletedAt: true } },
        officeStaff: { select: { schoolId: true } },
      },
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Tài khoản không còn hoạt động');
    // Token phát hành trước lần đổi mật khẩu gần nhất → vô hiệu.
    if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }

    const teacher = user.teacher && !user.teacher.deletedAt ? user.teacher : null;
    const student = user.student && !user.student.deletedAt ? user.student : null;
    const authUser: AuthUser = {
      id: user.id,
      roles: user.roles.map((r) => r.role.code),
      teacherId: teacher?.id ?? null,
      studentId: student?.id ?? null,
      schoolId: teacher?.schoolId ?? student?.schoolId ?? user.officeStaff?.schoolId ?? null,
      mustChangePassword: user.mustChangePassword,
    };

    if (authUser.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD_KEY, targets)) {
      throw new ForbiddenException('Bạn cần đổi mật khẩu trước khi tiếp tục');
    }

    req.user = authUser;
    return true;
  }
}

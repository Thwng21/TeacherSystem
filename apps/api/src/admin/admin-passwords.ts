import { Body, Controller, Get, HttpCode, Injectable, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import type { Prisma, RoleCode } from '@prisma/client';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';

/** Băm mật khẩu tốn CPU và bộ nhớ: mỗi lượt gọi chỉ nhận chừng này, trang web tự chia nhỏ. */
export const RESET_BATCH = 25;
const TARGET_MAX = 5000;

export class ResetPasswordsDto {
  @ApiProperty({ type: [String], description: `User.id, tối đa ${RESET_BATCH} mỗi lượt` })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(RESET_BATCH)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids: string[];
}

export class ResetTargetsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['SYSTEM_ADMIN', 'TEACHER', 'STUDENT', 'OFFICE'])
  role?: RoleCode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

const SELECT = {
  id: true,
  email: true,
  username: true,
  profile: { select: { fullName: true } },
  roles: { select: { role: { select: { code: true } } } },
  student: {
    select: {
      studentCode: true,
      memberships: { where: { status: 'ACTIVE', class: { deletedAt: null, academicYear: { isCurrent: true } } }, orderBy: { joinedAt: 'asc' }, take: 1, select: { class: { select: { name: true } } } },
    },
  },
} satisfies Prisma.UserSelect;
type Row = Prisma.UserGetPayload<{ select: typeof SELECT }>;

const infoOf = (u: Row) => ({
  id: u.id,
  fullName: u.profile?.fullName ?? '',
  // Học sinh đăng nhập bằng mã học sinh
  login: u.student?.studentCode ?? u.email ?? u.username ?? '',
  roles: u.roles.map((r) => r.role.code),
  className: u.student?.memberships[0]?.class.name ?? null,
});

@Injectable()
export class AdminPasswordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
  ) {}

  /** Mọi tài khoản đang hoạt động khớp bộ lọc, trừ chính người đang thao tác. */
  async targets(actor: AuthUser, q: ResetTargetsQueryDto) {
    const search = q.search?.trim();
    const like = { contains: search, mode: 'insensitive' as const };
    const rows = await this.prisma.user.findMany({
      where: {
        id: { not: actor.id },
        deletedAt: null,
        status: 'ACTIVE',
        roles: q.role ? { some: { role: { code: q.role } } } : undefined,
        OR: search ? [{ email: like }, { username: like }, { profile: { fullName: like } }] : undefined,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: TARGET_MAX,
      select: SELECT,
    });
    return rows.map(infoOf);
  }

  /**
   * Cấp mật khẩu tạm. Mật khẩu cũ mất hiệu lực, mọi thiết bị bị đăng xuất, lần đăng nhập tới phải đặt mật khẩu mới.
   * Bỏ qua chính mình và tài khoản không hoạt động; mật khẩu tạm chỉ trả về một lần, không lưu và không ghi nhật ký.
   */
  async reset(actor: AuthUser, ids: string[], meta: RequestMeta) {
    const rows = await this.prisma.user.findMany({ where: { id: { in: ids.filter((id) => id !== actor.id) }, deletedAt: null, status: 'ACTIVE' }, select: SELECT });
    const prepared = await Promise.all(
      rows.map(async (u) => {
        const temporaryPassword = this.passwords.generateTemporary();
        return { ...infoOf(u), temporaryPassword, passwordHash: await this.passwords.hash(temporaryPassword) };
      }),
    );
    if (prepared.length) {
      const now = new Date();
      const userIds = prepared.map((p) => p.id);
      await this.prisma.$transaction(
        async (tx) => {
          for (const p of prepared) {
            await tx.user.update({ where: { id: p.id }, data: { passwordHash: p.passwordHash, mustChangePassword: true, passwordChangedAt: now, failedLoginCount: 0, lockedUntil: null } });
          }
          await tx.refreshToken.updateMany({ where: { userId: { in: userIds }, revokedAt: null }, data: { revokedAt: now } });
          // Liên kết “quên mật khẩu” gửi trước đó không được ghi đè mật khẩu vừa cấp
          await tx.passwordResetToken.updateMany({ where: { userId: { in: userIds }, usedAt: null }, data: { usedAt: now } });
          await this.audit.log(
            { actorId: actor.id, action: 'admin.reset_password', entityType: 'user', entityId: userIds.length === 1 ? userIds[0] : null, metadata: { count: userIds.length, userIds }, ip: meta.ip },
            tx,
          );
        },
        { timeout: 60_000 },
      );
    }
    const done = new Set(prepared.map((p) => p.id));
    return {
      credentials: prepared.map(({ passwordHash: _, ...p }) => p),
      skipped: ids.filter((id) => !done.has(id)),
    };
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('SYSTEM_ADMIN')
@Controller('admin/passwords')
export class AdminPasswordsController {
  constructor(private readonly service: AdminPasswordsService) {}

  @Get('targets')
  @ApiOperation({ summary: 'Các tài khoản cấp lại mật khẩu được, theo bộ lọc' })
  targets(@CurrentUser() actor: AuthUser, @Query() q: ResetTargetsQueryDto) {
    return this.service.targets(actor, q);
  }

  @Post('reset')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cấp mật khẩu tạm cho giáo viên, giáo vụ, học sinh, quản trị' })
  reset(@CurrentUser() actor: AuthUser, @Body() dto: ResetPasswordsDto, @ReqMeta() meta: RequestMeta) {
    return this.service.reset(actor, dto.ids, meta);
  }
}

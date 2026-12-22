import { Controller, Get, HttpCode, Module, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { StorageService } from '../files/storage.service';
import { BackupService } from './backup.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('SYSTEM_ADMIN')
@Controller('admin')
export class BackupController {
  constructor(
    private readonly backup: BackupService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  @Get('storage')
  @ApiOperation({ summary: 'Đối chiếu tệp trong database với kho tệp' })
  check() {
    return this.storage.check();
  }

  @Post('storage/migrate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Chép tệp còn trên đĩa máy chủ lên kho đám mây' })
  async migrate(@CurrentUser() user: AuthUser, @ReqMeta() m: RequestMeta) {
    const r = await this.storage.check(true);
    await this.audit.log({ actorId: user.id, action: 'storage.migrate', entityType: 'system', metadata: { moved: r.moved, missing: r.missingCount }, ip: m.ip });
    return r;
  }

  @Get('backups')
  @ApiOperation({ summary: 'Các bản sao lưu database' })
  list() {
    return this.backup.status();
  }

  @Post('backups')
  @ApiOperation({ summary: 'Sao lưu ngay' })
  async create(@CurrentUser() user: AuthUser, @ReqMeta() m: RequestMeta) {
    const r = await this.backup.create();
    await this.audit.log({ actorId: user.id, action: 'backup.create', entityType: 'system', metadata: { name: r.name, rows: r.rows }, ip: m.ip });
    return r;
  }

  @Post('backups/:name/verify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đọc trọn bản sao lưu để kiểm tra không bị hỏng' })
  verify(@Param('name') name: string) {
    return this.backup.verify(name);
  }

  @Get('backups/:name')
  @ApiOperation({ summary: 'Tải bản sao lưu về máy' })
  async download(@CurrentUser() user: AuthUser, @Param('name') name: string, @ReqMeta() m: RequestMeta) {
    const file = await this.backup.download(name);
    await this.audit.log({ actorId: user.id, action: 'backup.download', entityType: 'system', metadata: { name }, ip: m.ip });
    return file;
  }
}

@Module({ controllers: [BackupController], providers: [BackupService] })
export class BackupModule {}

import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AnnounceDto, NotificationQueryDto } from './notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Thông báo của tôi (mới nhất trước)' })
  list(@CurrentUser() user: AuthUser, @Query() q: NotificationQueryDto) {
    return this.svc.list(user, q);
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: AuthUser) {
    return { unread: await this.svc.unreadCount(user) };
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@CurrentUser() user: AuthUser) {
    return this.svc.markAllRead(user);
  }

  @Post(':id/read')
  @HttpCode(200)
  read(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.markRead(user, id);
  }

  @Delete(':id')
  dismiss(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.dismiss(user, id);
  }

  // ───────── Giáo viên ─────────

  @Post('announce')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Gửi thông báo cho học sinh các lớp' })
  announce(@CurrentUser() user: AuthUser, @Body() dto: AnnounceDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.announce(user, dto, meta);
  }

  @Get('sent')
  @Roles('TEACHER')
  sent(@CurrentUser() user: AuthUser) {
    return this.svc.sent(user);
  }

  @Delete('sent/:id')
  @Roles('TEACHER')
  @HttpCode(204)
  async retract(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    await this.svc.retract(user, id, meta);
  }
}

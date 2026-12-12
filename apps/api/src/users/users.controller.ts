import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { Throttle } from '@nestjs/throttler';
import { ChangeEmailDto, CreateTeacherDto, UpdateMyProfileDto, UpdateUserStatusDto, UsersQueryDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Danh sách tài khoản (quản trị)' })
  list(@Query() q: UsersQueryDto) {
    return this.users.list(q);
  }

  @Post('teachers')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Tạo tài khoản giáo viên' })
  createTeacher(@CurrentUser() actor: AuthUser, @Body() dto: CreateTeacherDto, @ReqMeta() meta: RequestMeta) {
    return this.users.createTeacher(actor, dto, meta);
  }

  @Patch('me/profile')
  @ApiOperation({ summary: 'Cập nhật hồ sơ của chính mình' })
  updateMyProfile(@CurrentUser() actor: AuthUser, @Body() dto: UpdateMyProfileDto) {
    return this.users.updateMyProfile(actor, dto);
  }

  @Patch('me/email')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Đổi email đăng nhập của chính mình (xác nhận bằng mật khẩu hiện tại)' })
  changeMyEmail(@CurrentUser() actor: AuthUser, @Body() dto: ChangeEmailDto, @ReqMeta() meta: RequestMeta) {
    return this.users.changeMyEmail(actor, dto, meta);
  }

  @Patch(':id/status')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Kích hoạt / ngừng kích hoạt tài khoản' })
  setStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.users.setStatus(actor, id, dto, meta);
  }
}

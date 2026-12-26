import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { ChangeEmailDto, CreateTeacherDto, DeleteUserDto, UpdateMyProfileDto, UpdateSettingsDto, UpdateUserStatusDto, UsersQueryDto } from './dto/users.dto';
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

  @Get('me/settings')
  @ApiOperation({ summary: 'Cài đặt cá nhân' })
  mySettings(@CurrentUser() actor: AuthUser) {
    return this.users.mySettings(actor);
  }

  @Patch('me/settings')
  updateMySettings(@CurrentUser() actor: AuthUser, @Body() dto: UpdateSettingsDto) {
    return this.users.updateMySettings(actor, dto);
  }

  @Patch('me/email')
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

  @Get(':id/deletion-preview')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Xem truoc du lieu se bi xoa cung tai khoan' })
  deletionPreview(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.deletionPreview(actor, id);
  }

  @Delete(':id')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Xoa vinh vien tai khoan giao vien / hoc sinh va du lieu lien quan' })
  remove(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeleteUserDto, @ReqMeta() meta: RequestMeta) {
    return this.users.deleteUser(actor, id, dto, meta);
  }
}

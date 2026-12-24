import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { StudentsQueryDto, TransferStudentDto, UpdateStudentDto } from './dto/students.dto';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @Get()
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Tìm học sinh (giáo viên: trong các lớp được phân công)' })
  list(@CurrentUser() user: AuthUser, @Query() q: StudentsQueryDto) {
    return this.students.list(user, q);
  }

  @Get('me')
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Hồ sơ và lớp học của chính học sinh' })
  me(@CurrentUser() user: AuthUser) {
    return this.students.me(user);
  }

  @Get(':id')
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Chi tiết học sinh + lịch sử lớp' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.students.get(user, id);
  }

  @Patch(':id')
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Cập nhật thông tin học sinh' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStudentDto, @ReqMeta() meta: RequestMeta) {
    return this.students.update(user, id, dto, meta);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Cấp mật khẩu tạm mới (trả về một lần)' })
  resetPassword(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.students.resetPassword(user, id, meta);
  }

  @Post(':id/transfer')
  @HttpCode(200)
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Chuyển lớp (giữ lịch sử lớp cũ)' })
  transfer(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferStudentDto, @ReqMeta() meta: RequestMeta) {
    return this.students.transfer(user, id, dto, meta);
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Ngừng kích hoạt tài khoản học sinh' })
  deactivate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.students.setAccountStatus(user, id, 'INACTIVE', meta);
  }

  @Post(':id/activate')
  @HttpCode(200)
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Kích hoạt lại tài khoản học sinh' })
  activate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.students.setAccountStatus(user, id, 'ACTIVE', meta);
  }
}

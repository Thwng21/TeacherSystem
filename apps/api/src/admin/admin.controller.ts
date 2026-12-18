import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AdminContentQueryDto } from './admin.dto';
import { AdminService } from './admin.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('SYSTEM_ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Tổng quan quản trị: số liệu hệ thống, giáo viên chờ duyệt, hoạt động gần đây' })
  overview() {
    return this.admin.overview();
  }

  @Get('stats')
  @ApiOperation({ summary: 'Số lượng nội dung toàn hệ thống + dung lượng database theo bảng' })
  stats() {
    return this.admin.stats();
  }

  @Post('maintenance/cleanup')
  @HttpCode(200)
  @ApiOperation({ summary: 'Dọn ngay nhật ký cũ và phiên đăng nhập hết hạn' })
  cleanup(@CurrentUser() actor: AuthUser, @ReqMeta() meta: RequestMeta) {
    return this.admin.cleanupNow(actor, meta);
  }

  @Get('teachers')
  @ApiOperation({ summary: 'Danh sách giáo viên cho ô lọc' })
  teachers() {
    return this.admin.teacherOptions();
  }

  @Get('assignments')
  @ApiOperation({ summary: 'Mọi đề, bài kiểm tra, trò chơi, bài thực hành của mọi giáo viên' })
  assignments(@Query() q: AdminContentQueryDto) {
    return this.admin.assignments(q);
  }

  @Get('assignments/:id')
  @ApiOperation({ summary: 'Xem nhanh một đề' })
  assignment(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.assignment(id);
  }

  @Delete('assignments/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá một đề / bài (xoá mềm)' })
  removeAssignment(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.admin.removeAssignment(actor, id, meta);
  }

  @Get('classes')
  @ApiOperation({ summary: 'Mọi lớp học' })
  classes(@Query() q: AdminContentQueryDto) {
    return this.admin.classes(q);
  }

  @Delete('classes/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá một lớp (xoá mềm)' })
  removeClass(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.admin.removeClass(actor, id, meta);
  }

  @Get('lesson-plans')
  @ApiOperation({ summary: 'Mọi giáo án' })
  lessonPlans(@Query() q: AdminContentQueryDto) {
    return this.admin.lessonPlans(q);
  }

  @Delete('lesson-plans/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Xoá một giáo án (xoá mềm)' })
  removeLessonPlan(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.admin.removeLessonPlan(actor, id, meta);
  }
}

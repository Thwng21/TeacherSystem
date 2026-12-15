import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, PickType } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { BellScheduleDto, BulkDeleteLessonsDto, BulkUpdateLessonsDto, CreateEventDto, CreateLessonDto, DeleteLessonQueryDto, MoveLessonDto, RangeQueryDto, UpdateEventDto, UpdateLessonDto } from './dto/timetable.dto';
import { TimetableService } from './timetable.service';

class RescheduleDto extends PickType(CreateLessonDto, ['date', 'period', 'startTime', 'endTime', 'room', 'note'] as const) {}

@ApiTags('Timetable')
@ApiBearerAuth()
@Controller('timetable')
export class TimetableController {
  constructor(private readonly timetable: TimetableService) {}

  @Get()
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Thời khóa biểu cá nhân trong khoảng ngày (tiết dạy + sự kiện)' })
  week(@CurrentUser() user: AuthUser, @Query() q: RangeQueryDto) {
    return this.timetable.week(user, q);
  }

  @Get('stats')
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Thống kê số tiết theo trạng thái/lớp trong khoảng ngày' })
  stats(@CurrentUser() user: AuthUser, @Query() q: RangeQueryDto) {
    return this.timetable.stats(user, q);
  }

  @Get('bell')
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Khung giờ (buổi, số tiết, giờ từng tiết) của giáo viên' })
  bell(@CurrentUser() user: AuthUser) {
    return this.timetable.bellSchedule(user);
  }

  @Put('bell')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Lưu khung giờ riêng (buổi tối, giảng viên ĐH, ca trung tâm…)' })
  saveBell(@CurrentUser() user: AuthUser, @Body() body: BellScheduleDto) {
    return this.timetable.saveBellSchedule(user, body);
  }

  @Get('student')
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Lịch học của học sinh' })
  student(@CurrentUser() user: AuthUser, @Query() q: RangeQueryDto) {
    return this.timetable.studentWeek(user, q);
  }

  @Post()
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Tạo tiết dạy (một lần hoặc lặp hằng tuần)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLessonDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.create(user, dto, meta);
  }

  @Patch('bulk')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Sua nhieu tiet cung luc (mau o, mau ten lop, trang thai, gio, phong, ghi chu)' })
  bulkUpdate(@CurrentUser() user: AuthUser, @Body() dto: BulkUpdateLessonsDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.bulkUpdate(user, dto, meta);
  }

  @Post('bulk-delete')
  @HttpCode(200)
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Xoa nhieu tiet da chon' })
  bulkDelete(@CurrentUser() user: AuthUser, @Body() dto: BulkDeleteLessonsDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.bulkRemove(user, dto, meta);
  }

  @Patch(':id')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Sửa tiết dạy / đổi trạng thái (đã dạy, nghỉ…)' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLessonDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.update(user, id, dto, meta);
  }

  @Post(':id/reschedule')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Đổi tiết: giữ tiết gốc (Đã đổi tiết) và tạo tiết mới' })
  reschedule(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.reschedule(user, id, dto, meta);
  }

  @Delete(':id')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Xóa tiết (một tiết / từ tiết này về sau / cả chuỗi)' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: DeleteLessonQueryDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.remove(user, id, q.scope, meta);
  }

  @Post('events')
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Thêm sự kiện cá nhân (họp, dự giờ, kiểm tra…)' })
  createEvent(@CurrentUser() user: AuthUser, @Body() dto: CreateEventDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.createEvent(user, dto, meta);
  }

  @Post(':id/move')
  @HttpCode(200)
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Kéo thả tiết sang ô khác (một tiết / các tuần sau; đổi chỗ nếu ô đích có tiết)' })
  move(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveLessonDto, @ReqMeta() meta: RequestMeta) {
    return this.timetable.move(user, id, dto, meta);
  }

  @Patch('events/:id')
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Sửa sự kiện (thời gian, màu…)' })
  updateEvent(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEventDto) {
    return this.timetable.updateEvent(user, id, dto);
  }

  @Delete('events/:id')
  @HttpCode(204)
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Xóa sự kiện cá nhân' })
  async removeEvent(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.timetable.removeEvent(user, id);
  }
}

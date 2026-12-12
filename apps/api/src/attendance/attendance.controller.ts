import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AttendanceService } from './attendance.service';
import { CheckinDto, DayQueryDto, RangeDto, SaveAttendanceDto } from './dto/attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  @ApiOperation({ summary: 'Tổng quan điểm danh các lớp (hôm nay + 30 ngày)' })
  overview(@CurrentUser() user: AuthUser) {
    return this.attendance.overview(user);
  }

  @Get('classes/:classId')
  @ApiOperation({ summary: 'Danh sách điểm danh một lớp trong một ngày' })
  day(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Query() q: DayQueryDto) {
    return this.attendance.getDay(user, classId, q.date, q.timetableEntryId);
  }

  @Put('classes/:classId')
  @ApiOperation({ summary: 'Lưu / chốt điểm danh' })
  save(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SaveAttendanceDto, @ReqMeta() meta: RequestMeta) {
    return this.attendance.save(user, classId, dto, meta);
  }

  @Post('classes/:classId/code')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mở hoặc đổi mã điểm danh 6 số cho học sinh tự nhập' })
  code(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() q: DayQueryDto) {
    return this.attendance.openCode(user, classId, q.date, q.timetableEntryId);
  }

  @Post('sessions/:id/close-code')
  @HttpCode(200)
  closeCode(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.attendance.closeCode(user, id);
  }

  @Get('classes/:classId/summary')
  @ApiOperation({ summary: 'Thống kê chuyên cần của lớp' })
  summary(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Query() q: RangeDto) {
    return this.attendance.summary(user, classId, q.from, q.to);
  }

  @Get('sessions/:id/history')
  @ApiOperation({ summary: 'Nhật ký thay đổi điểm danh' })
  history(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.attendance.history(user, id);
  }
}

@ApiTags('Attendance')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/attendance')
export class StudentAttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.attendance.mine(user);
  }

  @Post('checkin')
  @HttpCode(200)
  @ApiOperation({ summary: 'Học sinh tự điểm danh bằng mã 6 số' })
  checkin(@CurrentUser() user: AuthUser, @Body() dto: CheckinDto) {
    return this.attendance.checkin(user, dto.code);
  }
}

import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AssignmentsService } from './assignments.service';
import { AssignClassesDto, CreateAssignmentDto, GradebookQueryDto, ManualGradeDto, PublishDto, SaveAnswersDto, SaveScansDto, SaveScoresDto, SetTargetsDto, UpdateAssignmentDto } from './dto/assignments.dto';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function xlsxFile(buffer: Buffer, filename: string): StreamableFile {
  return new StreamableFile(buffer, {
    type: XLSX_MIME,
    disposition: `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    length: buffer.length,
  });
}

@ApiTags('Assignments')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly svc: AssignmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Bài tập & kiểm tra của giáo viên' })
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user);
  }

  @Post()
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Tạo bài kiểm tra trên giấy hoặc bài trực tuyến' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAssignmentDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.create(user, dto, meta);
  }

  @Get('gradebook')
  @ApiOperation({ summary: 'Sổ điểm của một lớp (mọi bài có điểm)' })
  gradebook(@CurrentUser() user: AuthUser, @Query() q: GradebookQueryDto) {
    return this.svc.gradebook(user, q.classId);
  }

  @Get('gradebook/export')
  @ApiOperation({ summary: 'Xuất sổ điểm lớp ra Excel' })
  async exportGradebook(@CurrentUser() user: AuthUser, @Query() q: GradebookQueryDto) {
    const { buffer, filename } = await this.svc.exportGradebook(user, q.classId);
    return xlsxFile(buffer, filename);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.get(user, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa bài; sửa câu hỏi/thang điểm sẽ chấm lại các bài đã nộp' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAssignmentDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.update(user, id, dto, meta);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    await this.svc.remove(user, id, meta);
  }

  @Post(':id/duplicate')
  @Roles('TEACHER')
  duplicate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.duplicate(user, id, meta);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Giao bài cho lớp' })
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignClassesDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.assign(user, id, dto, meta);
  }

  @Put(':id/classes/:classId/students')
  @ApiOperation({ summary: 'Đổi người nhận của lớp đã giao: rỗng = cả lớp, có danh sách = chỉ các em đó' })
  setTargets(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SetTargetsDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.setTargets(user, id, classId, dto.studentIds, meta);
  }

  @Delete(':id/classes/:classId')
  @ApiOperation({ summary: 'Thu hồi bài khỏi lớp (xóa bài làm/điểm của lớp đó)' })
  unassign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.unassign(user, id, classId, meta);
  }

  @Get(':id/classes/:classId/sheet')
  @ApiOperation({ summary: 'Bảng điểm một lớp: học sinh, điểm, trạng thái, thống kê' })
  sheet(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.svc.sheet(user, id, classId);
  }

  @Get(':id/classes/:classId/scans')
  @ApiOperation({ summary: 'Kết quả đã quét từ phiếu trả lời' })
  scans(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.svc.scans(user, id, classId);
  }

  @Put(':id/classes/:classId/scans')
  @ApiOperation({ summary: 'Lưu bài quét bằng camera: chấm lại ở máy chủ theo mã đề' })
  saveScans(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: SaveScansDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.saveScans(user, id, classId, dto, meta);
  }

  @Put(':id/classes/:classId/scores')
  @ApiOperation({ summary: 'Nhập điểm bài kiểm tra trên giấy' })
  saveScores(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: SaveScoresDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.saveScores(user, id, classId, dto, meta);
  }

  @Post(':id/classes/:classId/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Trả bài (công bố điểm cho học sinh) hoặc thu hồi' })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: PublishDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.publishClass(user, id, classId, dto.publish, meta);
  }

  @Get(':id/classes/:classId/export')
  async exportSheet(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string) {
    const { buffer, filename } = await this.svc.exportSheet(user, id, classId);
    return xlsxFile(buffer, filename);
  }

  @Get(':id/submissions/:submissionId')
  @ApiOperation({ summary: 'Chi tiết bài làm trực tuyến' })
  submission(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('submissionId', ParseUUIDPipe) sid: string) {
    return this.svc.submissionDetail(user, id, sid);
  }

  @Patch(':id/submissions/:submissionId/grade')
  @ApiOperation({ summary: 'Chấm tay (tự luận / điều chỉnh) + nhận xét' })
  grade(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) sid: string,
    @Body() dto: ManualGradeDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.gradeSubmission(user, id, sid, dto, meta);
  }
}

@ApiTags('Assignments')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student')
export class StudentAssignmentsController {
  constructor(private readonly svc: AssignmentsService) {}

  @Get('assignments')
  @ApiOperation({ summary: 'Bài tập trực tuyến được giao' })
  list(@CurrentUser() user: AuthUser) {
    return this.svc.studentList(user);
  }

  @Get('grades')
  @ApiOperation({ summary: 'Điểm của em (đã được trả)' })
  grades(@CurrentUser() user: AuthUser) {
    return this.svc.studentGrades(user);
  }

  @Get('assignments/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.studentGet(user, id);
  }

  @Post('assignments/:id/start')
  @HttpCode(200)
  @ApiOperation({ summary: 'Bắt đầu một lượt làm bài' })
  start(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.start(user, id, meta);
  }

  @Put('assignments/:id/answers')
  @ApiOperation({ summary: 'Lưu tự động câu trả lời' })
  save(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveAnswersDto) {
    return this.svc.saveAnswers(user, id, dto.answers);
  }

  @Post('assignments/:id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Nộp bài; máy chủ tự chấm' })
  submit(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveAnswersDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.submit(user, id, dto.answers, meta);
  }
}

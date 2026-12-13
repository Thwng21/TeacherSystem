import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Injectable, Param, type PipeTransform, ParseUUIDPipe, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PRACTICE_MAX_FILE_MB } from '@teacheros/shared';
import { PublishDto } from '../assignments/dto/assignments.dto';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AssignPracticeDto, CreatePracticeDto, ProgressDto, RubricGradeDto, SubmitPracticeDto, UpdatePracticeDto } from './dto/practice.dto';
import { PracticeService } from './practice.service';

@Injectable()
class KitKeyPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (typeof value !== 'string' || !/^[a-z0-9-]{3,80}$/.test(value)) throw new BadRequestException('Mã phiếu không hợp lệ');
    return value;
  }
}

@ApiTags('Practice')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('practice')
export class PracticeController {
  constructor(private readonly svc: PracticeService) {}

  @Get()
  @ApiOperation({ summary: 'Bài thực hành của giáo viên' })
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user);
  }

  @Get('kits/state')
  @ApiOperation({ summary: 'Phiếu soạn sẵn đã giao cho lớp nào + gợi ý phiếu cho các tiết 7 ngày tới' })
  kitState(@CurrentUser() user: AuthUser) {
    return this.svc.kitState(user);
  }

  @Post('kits/:key')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Mở (tạo nếu chưa có) bài thực hành từ phiếu soạn sẵn' })
  fromKit(@CurrentUser() user: AuthUser, @Param('key', KitKeyPipe) key: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.fromKit(user, key, meta);
  }

  @Post('kits/:key/assign')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Giao ngay phiếu soạn sẵn cho lớp' })
  assignKit(@CurrentUser() user: AuthUser, @Param('key', KitKeyPipe) key: string, @Body() dto: AssignPracticeDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.assignKit(user, key, dto, meta);
  }

  @Post()
  @Roles('TEACHER')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePracticeDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.create(user, dto, meta);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePracticeDto, @ReqMeta() meta: RequestMeta) {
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
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignPracticeDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.assign(user, id, dto, meta);
  }

  @Delete(':id/classes/:classId')
  unassign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.unassign(user, id, classId, meta);
  }

  @Get(':id/classes/:classId/submissions')
  @ApiOperation({ summary: 'Bài nộp của một lớp' })
  submissions(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.svc.classSubmissions(user, id, classId);
  }

  @Post(':id/classes/:classId/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Trả bài cho lớp (công bố điểm + nhận xét)' })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Body() dto: PublishDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.publish(user, id, classId, dto.publish, meta);
  }

  @Put(':id/submissions/:submissionId/grade')
  @ApiOperation({ summary: 'Chấm theo rubric' })
  grade(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) sid: string,
    @Body() dto: RubricGradeDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.grade(user, id, sid, dto, meta);
  }

  @Get(':id/submissions/:submissionId/file')
  @ApiOperation({ summary: 'Tải file học sinh nộp' })
  file(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('submissionId', ParseUUIDPipe) sid: string) {
    return this.svc.teacherFile(user, id, sid);
  }
}

@ApiTags('Practice')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/practice')
export class StudentPracticeController {
  constructor(private readonly svc: PracticeService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.svc.studentList(user);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.studentGet(user, id);
  }

  @Put(':id/progress')
  @ApiOperation({ summary: 'Đánh dấu các bước đã làm' })
  progress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProgressDto) {
    return this.svc.saveProgress(user, id, dto.checked);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Nộp bài: link dự án và/hoặc file (.sb3…)' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: PRACTICE_MAX_FILE_MB * 1024 * 1024, files: 1 } }))
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitPracticeDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.svc.submit(user, id, dto, file, meta);
  }

  @Get(':id/file')
  file(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.studentFile(user, id);
  }
}

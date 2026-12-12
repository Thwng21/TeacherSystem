import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LIB_MAX_FILE_MB } from '@teacheros/shared';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { CreateResourceDto, ShareDto, UpdateResourceDto } from './dto/library.dto';
import { LibraryService } from './library.service';

@ApiTags('Library')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('library')
export class LibraryController {
  constructor(private readonly svc: LibraryService) {}

  @Get('resources')
  @ApiOperation({ summary: 'Tài liệu của giáo viên (kể cả bài trong danh mục đã giao)' })
  list(@CurrentUser() user: AuthUser, @Query('lessonKey') lessonKey?: string) {
    return this.svc.list(user, lessonKey?.slice(0, 80));
  }

  @Post('resources')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Thêm tài liệu: tải file hoặc nhập link' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: LIB_MAX_FILE_MB * 1024 * 1024 + 1024, files: 1 } }))
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateResourceDto, @UploadedFile() file: Express.Multer.File | undefined, @ReqMeta() meta: RequestMeta) {
    return this.svc.create(user, dto, file, meta);
  }

  @Patch('resources/:id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateResourceDto) {
    return this.svc.update(user, id, dto);
  }

  @Delete('resources/:id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    await this.svc.remove(user, id, meta);
  }

  @Get('resources/:id/file')
  file(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.ownerFile(user, id);
  }

  @Post('resources/:id/share')
  @ApiOperation({ summary: 'Giao tài liệu cho lớp' })
  share(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShareDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.share(user, id, dto, meta);
  }

  @Delete('resources/:id/classes/:classId')
  @ApiOperation({ summary: 'Thu hồi tài liệu khỏi lớp' })
  unshare(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.unshare(user, id, classId, meta);
  }

  @Post('lessons/:slug/share')
  @ApiOperation({ summary: 'Giao một bài trong danh mục (kèm mô phỏng, nhiệm vụ) cho lớp' })
  shareLesson(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Body() dto: ShareDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.shareLesson(user, slug.slice(0, 80), dto, meta);
  }
}

@ApiTags('Library')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/library')
export class StudentLibraryController {
  constructor(private readonly svc: LibraryService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.svc.studentList(user);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.studentGet(user, id);
  }

  @Get(':id/file')
  file(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.studentFile(user, id);
  }
}

import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { CreateLessonPlanDto, LessonPlanQueryDto, SaveLessonPlanDto } from './dto/lesson-plans.dto';
import { LessonPlansService } from './lesson-plans.service';

@ApiTags('Lesson plans')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('lesson-plans')
export class LessonPlansController {
  constructor(private readonly plans: LessonPlansService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: LessonPlanQueryDto) {
    return this.plans.list(user, q);
  }

  @Post()
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Tạo giáo án (khung CV 5512 hoặc trống)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLessonPlanDto, @ReqMeta() meta: RequestMeta) {
    return this.plans.create(user, dto, meta);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.plans.get(user, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Lưu giáo án (tự động lưu)' })
  save(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveLessonPlanDto) {
    return this.plans.save(user, id, dto);
  }

  @Post(':id/versions')
  @ApiOperation({ summary: 'Chụp lại một phiên bản' })
  version(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.plans.saveVersion(user, id, meta);
  }

  @Post(':id/versions/:versionId/restore')
  restore(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.plans.restoreVersion(user, id, versionId);
  }

  @Post(':id/duplicate')
  duplicate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.plans.duplicate(user, id, meta);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.plans.remove(user, id, meta);
  }

  @Get(':id/export')
  @ApiOperation({ summary: 'Tải giáo án dạng Word (.doc)' })
  async export(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const { buffer, filename } = await this.plans.exportDoc(user, id);
    return new StreamableFile(buffer, {
      type: 'application/msword',
      disposition: `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      length: buffer.length,
    });
  }
}

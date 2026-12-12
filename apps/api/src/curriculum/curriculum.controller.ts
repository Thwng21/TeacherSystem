import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { CurriculumService } from './curriculum.service';
import { AssignClassesDto, CreateCurriculumDto, SaveStructureDto, UpdateCurriculumDto } from './dto/curriculum.dto';

class OutlineDto {
  @IsString()
  @MaxLength(20000)
  outline: string;
}

@ApiTags('Curriculum')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('curricula')
export class CurriculumController {
  constructor(private readonly curricula: CurriculumService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.curricula.list(user);
  }

  @Post()
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Tạo phân phối chương trình (có thể kèm mục lục dán từ SGK)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCurriculumDto, @ReqMeta() meta: RequestMeta) {
    return this.curricula.create(user, dto, meta);
  }

  @Post('preview-outline')
  @HttpCode(200)
  @ApiOperation({ summary: 'Xem trước kết quả đọc mục lục' })
  preview(@Body() dto: OutlineDto) {
    return this.curricula.previewOutline(dto.outline);
  }

  @Get('class/:classId/lessons')
  @ApiOperation({ summary: 'Bài học theo phân phối chương trình của lớp (để chọn khi xếp tiết)' })
  forClass(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.curricula.lessonsForClass(user, classId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.curricula.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCurriculumDto) {
    return this.curricula.update(user, id, dto);
  }

  @Put(':id/structure')
  @ApiOperation({ summary: 'Lưu chủ đề và bài học' })
  structure(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveStructureDto, @ReqMeta() meta: RequestMeta) {
    return this.curricula.saveStructure(user, id, dto, meta);
  }

  @Post(':id/outline')
  @HttpCode(200)
  append(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OutlineDto) {
    return this.curricula.appendOutline(user, id, dto.outline);
  }

  @Post(':id/duplicate')
  duplicate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.curricula.duplicate(user, id, meta);
  }

  @Put(':id/classes')
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignClassesDto) {
    return this.curricula.assignClasses(user, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.curricula.remove(user, id, meta);
  }
}

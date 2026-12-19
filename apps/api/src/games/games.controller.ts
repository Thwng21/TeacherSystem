import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { parseAssessment, parseAssessmentText, parseExam, parseExamText } from '@teacheros/shared';
import { readDocxParagraphs } from './docx-reader';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AssignGameDto, CreateGameDto, SubmitGameDto, UpdateGameDto } from './dto/games.dto';
import { SetTargetsDto } from '../assignments/dto/assignments.dto';
import { GamesService } from './games.service';

@ApiTags('Games')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('games')
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Get()
  @ApiOperation({ summary: 'Trò chơi học tập của giáo viên' })
  list(@CurrentUser() user: AuthUser) {
    return this.games.list(user);
  }

  @Post()
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Tạo trò chơi từ mẫu' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateGameDto, @ReqMeta() meta: RequestMeta) {
    return this.games.create(user, dto, meta);
  }

  @Post('import')
  @Roles('TEACHER')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đọc file đề (.docx/.txt) thành câu hỏi — chỉ xem trước, chưa lưu' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async importExam(@UploadedFile() file: Express.Multer.File | undefined, @Query('kind') kind?: string) {
    if (!file) throw new BadRequestException('Chưa chọn file đề');
    const name = file.originalname.toLowerCase();
    // kind=assessment: đủ 6 dạng câu của bài kiểm tra; mặc định: câu hỏi cho trò chơi
    const forTest = kind === 'assessment';
    try {
      if (name.endsWith('.docx')) {
        const paras = await readDocxParagraphs(file.buffer);
        return forTest ? parseAssessment(paras) : parseExam(paras);
      }
      if (name.endsWith('.txt') || name.endsWith('.md')) {
        const text = file.buffer.toString('utf8');
        return forTest ? parseAssessmentText(text) : parseExamText(text);
      }
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : 'Không đọc được file');
    }
    throw new BadRequestException(
      'Chỉ hỗ trợ file Word (.docx) hoặc văn bản (.txt). File .doc cũ: mở bằng Word rồi “Lưu thành” .docx; file PDF: sao chép nội dung và dán vào ô bên dưới.',
    );
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGameDto, @ReqMeta() meta: RequestMeta) {
    return this.games.update(user, id, dto, meta);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    await this.games.remove(user, id, meta);
  }

  @Post(':id/duplicate')
  @Roles('TEACHER')
  @ApiOperation({ summary: 'Nhân bản trò chơi' })
  duplicate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.games.duplicate(user, id, meta);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Giao trò chơi cho lớp' })
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignGameDto, @ReqMeta() meta: RequestMeta) {
    return this.games.assign(user, id, dto, meta);
  }

  @Put(':id/classes/:classId/students')
  @ApiOperation({ summary: 'Đổi người nhận của lớp đã giao: rỗng = cả lớp, có danh sách = chỉ các em đó' })
  setTargets(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SetTargetsDto, @ReqMeta() meta: RequestMeta) {
    return this.games.setTargets(user, id, classId, dto.studentIds, meta);
  }

  @Delete(':id/classes/:classId')
  @ApiOperation({ summary: 'Thu hồi trò chơi khỏi một lớp (xóa cả lượt chơi của lớp đó)' })
  unassign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.games.unassign(user, id, classId, meta);
  }

  @Get(':id/results')
  @ApiOperation({ summary: 'Kết quả theo lớp và tỉ lệ đúng từng câu' })
  results(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.results(user, id);
  }
}

@ApiTags('Games')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/games')
export class StudentGamesController {
  constructor(private readonly games: GamesService) {}

  @Get()
  @ApiOperation({ summary: 'Trò chơi được giao cho học sinh' })
  list(@CurrentUser() user: AuthUser) {
    return this.games.studentList(user);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.studentGet(user, id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Nộp một lượt chơi; máy chủ tự chấm' })
  submit(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitGameDto, @ReqMeta() meta: RequestMeta) {
    return this.games.submit(user, id, dto, meta);
  }
}

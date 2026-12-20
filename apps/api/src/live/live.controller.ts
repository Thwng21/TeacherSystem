import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { LiveEvent } from '@teacheros/shared';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { CreateLiveDto, ExtendLiveDto, LiveProgressDto } from './live.dto';
import { LiveService } from './live.service';

/** Một luồng sống tối đa chừng này rồi đóng để trình duyệt tự nối lại (proxy không cắt giữa chừng, token luôn mới). */
const STREAM_MS = 50_000;
const PING_MS = 15_000;

/**
 * Luồng NDJSON: mỗi dòng một LiveEvent. Gửi trạng thái đầy đủ ngay khi nối và mỗi khi có thay đổi.
 * Dùng POST + fetch (không phải EventSource) để gửi kèm Authorization như mọi request khác.
 */
function openStream(req: Request, res: Response, subscribe: (write: (e: LiveEvent) => void) => () => void) {
  req.socket.setTimeout(0);
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  const write = (e: LiveEvent) => {
    if (!res.writableEnded) res.write(`${JSON.stringify(e)}\n`);
  };
  const off = subscribe(write);
  const ping = setInterval(() => write({ t: 'ping' }), PING_MS);
  const stop = setTimeout(() => res.end(), STREAM_MS);
  res.on('close', () => {
    clearInterval(ping);
    clearTimeout(stop);
    off();
  });
}

@ApiTags('Live games')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('live')
export class LiveController {
  constructor(private readonly live: LiveService) {}

  @Get()
  @ApiOperation({ summary: 'Phòng thi đấu trực tiếp của giáo viên (lọc theo trò chơi)' })
  list(@CurrentUser() user: AuthUser, @Query('gameId') gameId?: string) {
    return this.live.list(user, gameId);
  }

  @Post()
  @ApiOperation({ summary: 'Mở phòng thi đấu trực tiếp cho một lớp' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLiveDto, @ReqMeta() meta: RequestMeta) {
    return this.live.create(user, dto, meta);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.live.get(user, id);
  }

  @Post(':id/start')
  @HttpCode(200)
  start(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.live.start(user, id);
  }

  @Post(':id/extend')
  @HttpCode(200)
  extend(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ExtendLiveDto) {
    return this.live.extend(user, id, dto.seconds);
  }

  @Post(':id/end')
  @HttpCode(200)
  end(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.live.end(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    this.live.remove(user, id);
  }

  @Post(':id/stream')
  @ApiOperation({ summary: 'Luồng cập nhật trực tiếp (NDJSON)' })
  stream(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request, @Res() res: Response) {
    // Kiểm tra quyền trước khi mở luồng để lỗi trả về dạng JSON như bình thường
    this.live.get(user, id);
    openStream(req, res, (write) => this.live.subscribe(user, id, 'teacher', write));
  }
}

@ApiTags('Live games')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/live')
export class StudentLiveController {
  constructor(private readonly live: LiveService) {}

  @Get()
  @ApiOperation({ summary: 'Phòng thi đấu đang mở cho lớp của học sinh' })
  list(@CurrentUser() user: AuthUser) {
    return this.live.studentList(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Vào phòng: trạng thái + đề (khi đã bắt đầu) + kết quả (khi đã kết thúc)' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.live.studentGet(user, id);
  }

  @Post(':id/progress')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gửi bài làm hiện tại; máy chủ chấm và cập nhật bảng xếp hạng' })
  progress(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LiveProgressDto) {
    return this.live.progress(user, id, dto.answers, !!dto.final);
  }

  @Post(':id/stream')
  stream(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request, @Res() res: Response) {
    this.live.assertStudent(user, id);
    openStream(req, res, (write) => this.live.subscribe(user, id, 'student', write));
  }
}

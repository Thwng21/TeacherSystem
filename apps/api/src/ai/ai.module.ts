import { Body, Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AnalyticsModule } from '../analytics/analytics.module';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { ChatDto, RenameDto } from './ai.dto';
import { AiService } from './ai.service';

@ApiTags('AI assistant')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('ai')
export class AiController {
  constructor(private readonly svc: AiService) {}

  @Get('status')
  status(@CurrentUser() user: AuthUser) {
    return this.svc.status(user);
  }

  @Get('conversations')
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user);
  }

  @Get('conversations/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.get(user, id);
  }

  @Patch('conversations/:id')
  @HttpCode(204)
  async rename(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenameDto) {
    await this.svc.rename(user, id, dto.title);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.remove(user, id);
  }

  /**
   * Gửi tin nhắn, nhận câu trả lời dạng luồng NDJSON:
   * {"t":"meta",...} → nhiều {"t":"delta","v":"..."} → (tùy chọn {"t":"error"}) → {"t":"done"}.
   */
  @Post('chat')
  @ApiOperation({ summary: 'Hỏi trợ lý AI (stream)' })
  async chat(@CurrentUser() user: AuthUser, @Body() dto: ChatDto, @Req() req: Request, @Res() res: Response) {
    const prepared = await this.svc.prepare(user, dto); // lỗi kiểm tra → JSON 4xx như bình thường
    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) ac.abort();
    });
    req.socket.setTimeout(0);
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const write = (e: Record<string, unknown>) => {
      if (!res.writableEnded) res.write(`${JSON.stringify(e)}\n`);
    };
    write({ t: 'meta', conversationId: prepared.conversationId, pseudonyms: prepared.pseudonyms });
    await prepared.run({ write, signal: ac.signal });
    res.end();
  }
}

@Module({
  imports: [AnalyticsModule],
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}

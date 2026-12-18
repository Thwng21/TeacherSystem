import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { MAX_QUESTIONS } from '@teacheros/shared';
import { Public } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'Kiểm tra API và kết nối cơ sở dữ liệu' })
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      // Mã commit đang chạy (Render tự đặt RENDER_GIT_COMMIT) — để biết bản triển khai đã mới chưa.
      const commit = (process.env.RENDER_GIT_COMMIT ?? process.env.GIT_COMMIT ?? '').slice(0, 7) || null;
      return { status: 'ok', db: 'up', commit, maxQuestions: MAX_QUESTIONS, time: new Date().toISOString() };
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'down' });
    }
  }
}

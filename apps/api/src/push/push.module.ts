import { BadRequestException, Body, Controller, Delete, Get, Global, HttpCode, Injectable, Logger, Module, Param, ParseUUIDPipe, Post, ServiceUnavailableException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { inQuiet, settingsOf } from '@teacheros/shared';
import webpush from 'web-push';
import { CurrentUser } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';

const KEY = 'push.vapid';
const MAX_DEVICES = 8;

/**
 * Máy chủ sẽ gửi yêu cầu tới địa chỉ do trình duyệt cung cấp, nên chỉ chấp nhận máy chủ thông báo
 * chính thức của các trình duyệt — không để lợi dụng gọi vào mạng nội bộ.
 */
export function isPushEndpoint(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  const h = u.hostname;
  return h === 'fcm.googleapis.com' || ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'].some((s) => h.endsWith(s));
}

export class SubscribeDto {
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  endpoint: string;

  @Matches(/^[\w-]{80,100}={0,2}$/)
  p256dh: string;

  @Matches(/^[\w-]{16,40}={0,2}$/)
  auth: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  device?: string;
}

const vnTime = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
/** Người này đang trong giờ yên lặng tự đặt */
export const quietNow = (preferences: unknown) => inQuiet(settingsOf(preferences).quiet, vnTime());

export interface PushMessage {
  title: string;
  body?: string | null;
  link?: string | null;
  tag?: string;
}

/** Thông báo đẩy (Web Push). Khóa VAPID lấy từ biến môi trường, nếu không có thì tự tạo một lần và lưu lại. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private keys: Promise<{ publicKey: string; privateKey: string }> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private vapid() {
    this.keys ??= this.loadKeys().catch((err) => {
      this.keys = null; // lần sau thử lại
      throw err;
    });
    return this.keys;
  }

  private async loadKeys() {
    const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
    if (pub && priv) return { publicKey: pub, privateKey: priv };
    const read = async () => (await this.prisma.systemSetting.findUnique({ where: { key: KEY } }))?.value as { publicKey: string; privateKey: string } | undefined;
    const saved = await read();
    if (saved) return saved;
    // Hai tiến trình cùng khởi động: chỉ bản ghi đầu tiên được giữ
    await this.prisma.systemSetting.createMany({ data: [{ key: KEY, value: { ...webpush.generateVAPIDKeys() } }], skipDuplicates: true });
    return (await read())!;
  }

  async info(user: AuthUser) {
    const [keys, devices] = await Promise.all([
      this.vapid(),
      this.prisma.pushSubscription.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { id: true, endpoint: true, device: true, createdAt: true, lastSentAt: true } }),
    ]);
    return { publicKey: keys.publicKey, devices };
  }

  async subscribe(user: AuthUser, dto: SubscribeDto) {
    if (!isPushEndpoint(dto.endpoint)) throw new BadRequestException('Trình duyệt này chưa được hỗ trợ thông báo đẩy');
    // Cùng một máy đổi tài khoản: thông báo chuyển sang người vừa đăng nhập
    const data = { userId: user.id, p256dh: dto.p256dh, auth: dto.auth, device: dto.device?.trim() || null };
    const s = await this.prisma.pushSubscription.upsert({ where: { endpoint: dto.endpoint }, create: { endpoint: dto.endpoint, ...data }, update: data });
    const old = await this.prisma.pushSubscription.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
    if (old.length) await this.prisma.pushSubscription.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return { id: s.id };
  }

  async unsubscribe(user: AuthUser, id: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { id, userId: user.id } });
  }

  async test(user: AuthUser) {
    const sent = await this.send([user.id], { title: 'Thông báo đã hoạt động', body: 'Từ giờ thầy cô và các em sẽ nhận thông báo ngay trên máy này.', link: '/', tag: 'test' }, true);
    if (!sent) throw new ServiceUnavailableException('Chưa gửi được tới máy nào. Hãy tắt rồi bật lại thông báo trên máy này.');
    return { sent };
  }

  /** Gửi tới mọi máy đã bật của những người này, trừ người đang trong giờ yên lặng. Không ném lỗi; máy đã gỡ được xóa khỏi danh sách. */
  async send(userIds: string[], msg: PushMessage, evenQuiet = false): Promise<number> {
    try {
      const all = await this.prisma.pushSubscription.findMany({ where: { userId: { in: userIds } }, include: { user: { select: { profile: { select: { preferences: true } } } } } });
      const subs = evenQuiet ? all : all.filter((s) => !quietNow(s.user.profile?.preferences));
      if (!subs.length) return 0;
      const keys = await this.vapid();
      const payload = JSON.stringify({ title: msg.title.slice(0, 120), body: msg.body?.slice(0, 300) ?? '', link: msg.link ?? '/', tag: msg.tag });
      const gone: string[] = [];
      const okIds: string[] = [];
      for (let i = 0; i < subs.length; i += 20) {
        await Promise.all(
          subs.slice(i, i + 20).map(async (s) => {
            try {
              await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
                vapidDetails: { subject: process.env.WEB_ORIGIN?.startsWith('https://') ? process.env.WEB_ORIGIN : 'https://teacheros.invalid', ...keys },
                TTL: 24 * 3600,
                timeout: 10_000,
              });
              okIds.push(s.id);
            } catch (err) {
              const code = (err as { statusCode?: number }).statusCode;
              if (code === 404 || code === 410) gone.push(s.id);
              else this.logger.warn(`Không gửi được thông báo đẩy (${code ?? (err as Error).message})`);
            }
          }),
        );
      }
      if (gone.length) await this.prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } });
      if (okIds.length) await this.prisma.pushSubscription.updateMany({ where: { id: { in: okIds } }, data: { lastSentAt: new Date() } });
      return okIds.length;
    } catch (err) {
      this.logger.error(`Thông báo đẩy lỗi: ${(err as Error).message}`);
      return 0;
    }
  }
}

@ApiTags('Push')
@ApiBearerAuth()
@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get()
  @ApiOperation({ summary: 'Khóa công khai và các máy đã bật thông báo' })
  info(@CurrentUser() user: AuthUser) {
    return this.push.info(user);
  }

  @Post()
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribeDto) {
    return this.push.subscribe(user, dto);
  }

  @Post('test')
  @HttpCode(200)
  test(@CurrentUser() user: AuthUser) {
    return this.push.test(user);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.push.unsubscribe(user, id);
  }
}

@Global()
@Module({ controllers: [PushController], providers: [PushService], exports: [PushService] })
export class PushModule {}

import { createECDH, randomBytes } from 'node:crypto';
import webpush from 'web-push';
import type { PrismaService } from '../prisma/prisma.service';
import { isPushEndpoint, PushService } from './push.module';

const device = (id: string) => {
  const e = createECDH('prime256v1');
  e.generateKeys();
  return { id, userId: 'u1', endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh: e.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') };
};

function fakePrisma(subs: ReturnType<typeof device>[]) {
  const settings = new Map<string, unknown>();
  const deleted: string[] = [];
  const touched: string[] = [];
  const prisma = {
    systemSetting: {
      findUnique: async ({ where }: { where: { key: string } }) => (settings.has(where.key) ? { value: settings.get(where.key) } : null),
      createMany: async ({ data }: { data: { key: string; value: unknown }[] }) => data.forEach((d) => settings.has(d.key) || settings.set(d.key, d.value)),
    },
    pushSubscription: {
      findMany: async () => subs,
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => deleted.push(...where.id.in),
      updateMany: async ({ where }: { where: { id: { in: string[] } } }) => touched.push(...where.id.in),
    },
  };
  return { prisma: prisma as unknown as PrismaService, deleted, touched, settings };
}

describe('Thông báo đẩy', () => {
  afterEach(() => jest.restoreAllMocks());

  it('chỉ nhận địa chỉ của máy chủ thông báo chính thức', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-sg2p.notify.windows.com/w/?token=a']) expect(isPushEndpoint(ok)).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/a', 'https://fcm.googleapis.com:8080/a', 'https://127.0.0.1/a', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/a', 'https://a@fcm.googleapis.com/x', 'https://evilpush.apple.com/a', 'abc'])
      expect(isPushEndpoint(bad)).toBe(false);
  });

  it('gửi tới mọi máy, xóa máy đã gỡ, giữ máy lỗi tạm thời', async () => {
    const f = fakePrisma([device('a'), device('b'), device('c')]);
    const send = jest.spyOn(webpush, 'sendNotification').mockImplementation(async (s) => {
      if (s.endpoint.endsWith('/b')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      if (s.endpoint.endsWith('/c')) throw Object.assign(new Error('busy'), { statusCode: 503 });
      return { statusCode: 201, body: '', headers: {} };
    });
    expect(await new PushService(f.prisma).send(['u1'], { title: 'Bài mới', body: 'x'.repeat(900), link: '/student' })).toBe(1);
    expect(send).toHaveBeenCalledTimes(3);
    const p = JSON.parse(send.mock.calls[0][1] as string);
    expect(p).toMatchObject({ title: 'Bài mới', link: '/student' });
    expect(p.body).toHaveLength(300);
    expect(f.deleted).toEqual(['b']);
    expect(f.touched).toEqual(['a']);
  });

  it('khóa tự tạo một lần, dùng lại được và mã hóa được nội dung thật', async () => {
    const f = fakePrisma([device('a')]);
    jest.spyOn(webpush, 'sendNotification').mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    await new PushService(f.prisma).send(['u1'], { title: 't' });
    const first = f.settings.get('push.vapid') as { publicKey: string; privateKey: string };
    await new PushService(f.prisma).send(['u1'], { title: 't' });
    expect(f.settings.get('push.vapid')).toBe(first);
    const d = device('a');
    const r = webpush.generateRequestDetails({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, '{"title":"t"}', { vapidDetails: { subject: 'https://example.com', ...first } });
    expect(r.body?.length).toBeGreaterThan(50);
  });

  it('không có máy nào thì không tạo khóa, không lỗi', async () => {
    const f = fakePrisma([]);
    expect(await new PushService(f.prisma).send(['u1'], { title: 't' })).toBe(0);
    expect(f.settings.size).toBe(0);
  });
});

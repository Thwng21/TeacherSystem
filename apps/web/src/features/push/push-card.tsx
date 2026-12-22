'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, Laptop, Send, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api-client';
import { relativeTime, shortDate } from '@/lib/format';

interface PushInfo {
  publicKey: string;
  devices: { id: string; endpoint: string; device: string | null; createdAt: string; lastSentAt: string | null }[];
}

type Support = 'checking' | 'ok' | 'denied' | 'ios' | 'none';

function deviceName(): string {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Điện thoại Android' : /Windows/.test(ua) ? 'Máy tính Windows' : /Mac/.test(ua) ? 'Máy Mac' : /Linux|CrOS/.test(ua) ? 'Máy tính' : 'Thiết bị';
  const browser = /Edg\//.test(ua) ? 'Edge' : /coc_coc/i.test(ua) ? 'Cốc Cốc' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Trình duyệt';
  return `${os}, ${browser}`;
}

function support(): Support {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return Notification.permission === 'denied' ? 'denied' : 'ok';
  // Safari trên iPhone chỉ có thông báo khi trang được thêm vào màn hình chính; iPad mới tự nhận là máy Mac
  const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios ? 'ios' : 'none';
}

const keyBytes = (k: string) => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(k.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

/** Bật / tắt thông báo ra màn hình khóa cho máy đang dùng, và danh sách các máy đã bật. */
export function PushCard({ area }: { area: 'teacher' | 'student' }) {
  const qc = useQueryClient();
  const [can, setCan] = useState<Support>('checking');
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const me = area === 'student' ? 'Em' : 'Thầy cô';
  const q = useQuery({ queryKey: ['push'], queryFn: () => api<PushInfo>('/push'), enabled: can !== 'checking' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['push'] });

  useEffect(() => {
    const s = support();
    setCan(s);
    if (s !== 'ok') return;
    void navigator.serviceWorker.getRegistration('/').then(async (r) => setEndpoint((await r?.pushManager.getSubscription())?.endpoint ?? null));
  }, []);

  const enable = useMutation({
    mutationFn: async () => {
      if ((await Notification.requestPermission()) !== 'granted') {
        setCan(support());
        throw new Error(`${me} chưa cho phép thông báo trong trình duyệt`);
      }
      const key = keyBytes(q.data!.publicKey);
      await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      // Khóa máy chủ đã đổi thì đăng ký cũ không nhận được nữa
      if (sub && !sameKey(sub.options.applicationServerKey, key)) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const j = sub.toJSON();
      await api('/push', { method: 'POST', body: { endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth, device: deviceName() } });
      setEndpoint(sub.endpoint);
    },
    onSuccess: async () => {
      toast.success('Đã bật thông báo trên máy này');
      await refresh();
    },
    onError: (e: Error) => toast.error(e.name === 'AbortError' ? 'Trình duyệt không kết nối được dịch vụ thông báo. Thử lại khi mạng ổn định.' : e.message || 'Không bật được thông báo'),
  });

  const remove = useMutation({
    mutationFn: async (d: PushInfo['devices'][number]) => {
      await api(`/push/${d.id}`, { method: 'DELETE' });
      if (d.endpoint === endpoint) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        await (await reg?.pushManager.getSubscription())?.unsubscribe();
        setEndpoint(null);
      }
    },
    onSuccess: async () => {
      toast.success('Đã tắt thông báo');
      await refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const test = useMutation({
    mutationFn: () => api('/push/test', { method: 'POST' }),
    onSuccess: () => toast.success('Đã gửi. Thông báo sẽ hiện trong vài giây.'),
    onError: (e: Error) => toast.error(e.message),
  });

  if (can === 'checking') return null;
  const devices = q.data?.devices ?? [];
  const here = devices.find((d) => d.endpoint === endpoint);

  return (
    <section aria-label="Thông báo trên máy này" className="rounded-sm border border-ivory-300 bg-white">
      <div className="flex flex-wrap items-center gap-4 px-4 py-4">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full ${here ? 'bg-leaf-100 text-leaf-600' : 'bg-ivory-200 text-muted'}`}>
          {here ? <BellRing aria-hidden className="size-5" /> : <BellOff aria-hidden className="size-5" />}
        </span>
        <div className="min-w-0 flex-1 basis-64">
          <p className="font-semibold text-navy-900">{here ? 'Máy này đang nhận thông báo' : 'Nhận thông báo trên máy này'}</p>
          <p className="mt-0.5 text-[13.5px] text-muted">
            {can === 'denied'
              ? 'Trình duyệt đang chặn thông báo của trang. Bấm biểu tượng ổ khóa cạnh địa chỉ trang, đổi Thông báo thành Cho phép, rồi tải lại trang.'
              : can === 'ios'
                ? 'Trên iPhone và iPad: bấm nút Chia sẻ của Safari, chọn Thêm vào MH chính, rồi mở hệ thống từ biểu tượng vừa thêm để bật thông báo.'
                : can === 'none'
                  ? 'Trình duyệt này không hỗ trợ. Hãy mở bằng Chrome, Edge hoặc Cốc Cốc bản mới.'
                  : area === 'student'
                    ? 'Bài mới, bài sắp hết hạn, điểm vừa trả và câu trả lời của thầy cô hiện ngay cả khi không mở trang.'
                    : 'Nhắc lịch dạy, bài học sinh nộp và câu hỏi mới hiện ngay cả khi không mở trang.'}
          </p>
        </div>
        {can === 'ok' &&
          (here ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => test.mutate()} loading={test.isPending}>
                <Send aria-hidden className="size-4" /> Gửi thử
              </Button>
              <Button variant="ghost" onClick={() => remove.mutate(here)} loading={remove.isPending}>
                Tắt
              </Button>
            </div>
          ) : (
            <Button onClick={() => enable.mutate()} loading={enable.isPending} disabled={!q.data}>
              <BellRing aria-hidden className="size-4" /> Bật thông báo
            </Button>
          ))}
      </div>
      {q.isError && <p className="border-t border-ivory-200 px-4 py-2.5 text-[13px] text-critical">Chưa tải được cài đặt thông báo: {q.error.message}</p>}
      {devices.length > 0 && (
        <ul className="divide-y divide-ivory-200 border-t border-ivory-200">
          {devices.map((d) => {
            const Icon = /iPhone|iPad|Android/.test(d.device ?? '') ? Smartphone : Laptop;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13.5px]">
                <Icon aria-hidden className="size-4 shrink-0 text-subtle" />
                <span className="min-w-0 flex-1 basis-40">
                  {d.device ?? 'Thiết bị'} {d.id === here?.id && <Badge tone="positive">Máy này</Badge>}
                </span>
                <span className="text-[12.5px] text-subtle">{d.lastSentAt ? `Gửi gần nhất ${relativeTime(d.lastSentAt)}` : `Bật ngày ${shortDate(d.createdAt)}`}</span>
                {d.id !== here?.id && (
                  <Button variant="ghost" size="sm" aria-label={`Tắt thông báo trên ${d.device ?? 'thiết bị'}`} disabled={remove.isPending} onClick={() => remove.mutate(d)}>
                    <Trash2 aria-hidden className="size-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

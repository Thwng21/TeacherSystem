'use client';

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type ReactNode } from 'react';
import { Eye, Maximize } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api-client';
import type { AssignmentOptions, FocusKind } from './extras-api';

interface FocusEvent {
  key: string;
  kind: FocusKind;
  leftAt: string;
  seconds: number;
}

/** iPhone không cho trang web mở toàn màn hình: bỏ qua yêu cầu này thay vì chặn học sinh làm bài. */
export const canFullscreen = () => typeof document !== 'undefined' && !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;
export const enterFullscreen = () => (canFullscreen() ? document.documentElement.requestFullscreen().catch(() => undefined) : Promise.resolve());
export const leaveFullscreen = () => {
  if (typeof document !== 'undefined' && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
};

export const NO_GUARD: AssignmentOptions = { monitorFocus: false, requireFull: false, blockCopy: false, allowComments: true };

const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
/** Cửa sổ mất tiêu điểm dưới mức này thường chỉ là thông báo của máy hoặc bàn phím ảo. */
const BLUR_GRACE = 2000;

/** Ghi lại các lần rời màn hình và báo dần cho máy chủ; mất mạng thì giữ lại để gửi sau. */
function useFocusLog(id: string, on: boolean, watchFull: boolean, offsetMs: number) {
  const queue = useRef(new Map<string, FocusEvent>());
  const open = useRef(new Map<'AWAY' | 'FULL', { e: FocusEvent; at: number }>());
  const sending = useRef(false);

  const flush = useCallback(async () => {
    if (!on || sending.current || !queue.current.size) return;
    const batch = [...queue.current.values()].slice(0, 50);
    sending.current = true;
    try {
      await api(`/student/assignments/${id}/focus`, { method: 'POST', body: { events: batch } });
      // Sự kiện đã đổi trong lúc gửi thì giữ lại để gửi tiếp
      for (const b of batch) if (queue.current.get(b.key) === b) queue.current.delete(b.key);
    } catch {
      /* gửi lại ở nhịp sau */
    } finally {
      sending.current = false;
    }
  }, [id, on]);

  const begin = useCallback(
    (slot: 'AWAY' | 'FULL', kind: FocusKind, at = Date.now()) => {
      if (open.current.has(slot)) return;
      const e: FocusEvent = { key: newKey(), kind, leftAt: new Date(at + offsetMs).toISOString(), seconds: 0 };
      open.current.set(slot, { e, at });
      queue.current.set(e.key, e);
      void flush();
    },
    [flush, offsetMs],
  );

  const measure = useCallback((slot: 'AWAY' | 'FULL') => {
    const o = open.current.get(slot);
    if (!o) return 0;
    const seconds = Math.min(86_400, Math.round((Date.now() - o.at) / 1000));
    o.e = { ...o.e, seconds };
    queue.current.set(o.e.key, o.e);
    return seconds;
  }, []);

  const end = useCallback(
    (slot: 'AWAY' | 'FULL') => {
      if (!open.current.has(slot)) return;
      const s = measure(slot);
      open.current.delete(slot);
      void flush();
      if (slot === 'AWAY') toast.warning(`Em vừa rời trang làm bài ${s} giây. Thầy cô nhìn thấy điều này.`);
    },
    [flush, measure],
  );

  const pasted = useCallback(() => {
    if (!on) return;
    const e: FocusEvent = { key: newKey(), kind: 'PASTE', leftAt: new Date(Date.now() + offsetMs).toISOString(), seconds: 0 };
    queue.current.set(e.key, e);
    void flush();
  }, [flush, offsetMs, on]);

  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const visibility = () => {
      clearTimeout(timer);
      if (document.hidden) begin('AWAY', 'HIDDEN');
      else if (document.hasFocus()) end('AWAY');
    };
    const blur = () => {
      const at = Date.now();
      clearTimeout(timer);
      timer = setTimeout(() => begin('AWAY', 'BLUR', at), BLUR_GRACE);
    };
    const focus = () => {
      clearTimeout(timer);
      end('AWAY');
    };
    // Vẫn đang ở ngoài: cập nhật số giây để giáo viên thấy ngay
    const beat = setInterval(() => {
      measure('AWAY');
      measure('FULL');
      void flush();
    }, 10_000);
    const net = () => void flush();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    window.addEventListener('online', net);
    return () => {
      clearTimeout(timer);
      clearInterval(beat);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
      window.removeEventListener('online', net);
    };
  }, [on, begin, end, flush, measure]);

  useEffect(() => {
    if (!on || !watchFull) return;
    const change = () => (document.fullscreenElement ? end('FULL') : begin('FULL', 'FULLSCREEN'));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, [on, watchFull, begin, end]);

  /** Chốt các lần đang mở trước khi nộp bài. */
  const finish = useCallback(async () => {
    measure('AWAY');
    measure('FULL');
    open.current.clear();
    await flush();
  }, [flush, measure]);

  return { pasted, finish };
}

export interface ExamGuard {
  finish: () => Promise<void>;
  wrap: (children: ReactNode) => ReactNode;
}

/** Lớp bảo vệ khi làm bài: theo dõi rời màn hình, toàn màn hình, chặn chép đề. */
export function useExamGuard(id: string, opt: AssignmentOptions, offsetMs: number): ExamGuard {
  const [full, setFull] = useState(true);
  const needFull = opt.requireFull && canFullscreen();
  const { pasted, finish } = useFocusLog(id, opt.monitorFocus, needFull, offsetMs);

  useEffect(() => {
    if (!needFull) return;
    const sync = () => setFull(!!document.fullscreenElement);
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [needFull]);

  const block = (e: ClipboardEvent) => {
    if (!opt.blockCopy) return;
    e.preventDefault();
    toast.info('Bài này không cho sao chép nội dung');
  };
  const onPaste = (e: ClipboardEvent) => {
    pasted();
    if (!opt.blockCopy) return;
    e.preventDefault();
    toast.info('Bài này không cho dán nội dung. Em tự gõ câu trả lời nhé.');
  };

  const wrap = (children: ReactNode) => (
    <div onCopy={block} onCut={block} onPaste={onPaste} onContextMenu={(e) => opt.blockCopy && e.preventDefault()} className={opt.blockCopy ? 'select-none [&_input]:select-text [&_textarea]:select-text' : undefined}>
      {opt.monitorFocus && (
        <p className="mb-4 flex items-start gap-2 rounded-sm border border-ivory-300 bg-sun-100 px-4 py-2.5 text-[13.5px] text-navy-900">
          <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
          Bài này có theo dõi. Khi em chuyển sang trang hoặc ứng dụng khác, thầy cô sẽ thấy thời điểm và số giây em rời đi.
        </p>
      )}
      {needFull && !full ? (
        <div className="grid min-h-[50dvh] place-items-center rounded-sm border border-ivory-300 bg-white p-6 text-center">
          <div>
            <Maximize aria-hidden className="mx-auto size-10 text-navy-700" />
            <p className="mt-3 font-serif text-[20px] font-semibold text-navy-900">Mở toàn màn hình để làm bài</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] text-muted">Bài làm của em vẫn được giữ nguyên. Đồng hồ (nếu có) vẫn đang chạy.</p>
            <Button className="mt-4" onClick={() => void enterFullscreen()}>
              <Maximize aria-hidden className="size-4" /> Mở toàn màn hình
            </Button>
          </div>
        </div>
      ) : null}
      <div className={needFull && !full ? 'hidden' : undefined}>{children}</div>
    </div>
  );
  return { finish, wrap };
}

/** Nói rõ trước khi bắt đầu để học sinh biết mình được theo dõi những gì. */
export function GuardNotice({ opt }: { opt: AssignmentOptions }) {
  if (!opt.monitorFocus && !opt.blockCopy) return null;
  const lines = [
    opt.monitorFocus && 'Thầy cô thấy các lần em chuyển sang trang hoặc ứng dụng khác khi đang làm bài. Hệ thống không quay màn hình, không bật camera.',
    opt.requireFull && 'Bài mở ở chế độ toàn màn hình.',
    opt.blockCopy && 'Không sao chép được đề và không dán được câu trả lời.',
  ].filter(Boolean) as string[];
  return (
    <div className="mx-auto mb-4 max-w-xl rounded-xs bg-sun-100 px-4 py-3 text-left text-[13.5px] text-navy-900">
      <p className="flex items-center gap-1.5 font-semibold">
        <Eye aria-hidden className="size-4 text-amber-600" /> Em cần biết trước khi làm
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-6">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

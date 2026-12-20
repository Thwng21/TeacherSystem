'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GameData, GameResult, LiveEvent, LivePlayer, LiveSessionSummary, LiveState } from '@teacheros/shared';
import { api, ApiError, apiStream } from '@/lib/api-client';

export const liveKeys = {
  list: (gameId?: string) => ['live', 'list', gameId ?? ''] as const,
  detail: (id: string) => ['live', id] as const,
  student: ['student-live'] as const,
  studentDetail: (id: string) => ['student-live', id] as const,
};

export interface StudentLiveView {
  state: LiveState;
  me: LivePlayer | null;
  data: GameData | null;
  showFeedback: boolean;
  answers: unknown;
  result: (GameResult & { showAnswers: boolean }) | null;
}

// ───────────────────────── Giáo viên ─────────────────────────

export const useLiveSessions = (gameId: string, enabled = true) =>
  useQuery({ queryKey: liveKeys.list(gameId), queryFn: () => api<LiveState[]>('/live', { query: { gameId } }), enabled, refetchInterval: enabled ? 15_000 : false });

export const useLiveSession = (id: string) => useQuery({ queryKey: liveKeys.detail(id), queryFn: () => api<LiveState>(`/live/${id}`), retry: 1 });

export function useCreateLive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { gameId: string; classId: string; durationSeconds: number }) => api<LiveState>('/live', { method: 'POST', body }),
    onSuccess: (s) => {
      qc.setQueryData(liveKeys.detail(s.id), s);
      void qc.invalidateQueries({ queryKey: ['live', 'list'] });
    },
  });
}

export function useLiveAction(id: string) {
  const qc = useQueryClient();
  const set = (s: LiveState) => qc.setQueryData(liveKeys.detail(id), s);
  return {
    start: useMutation({ mutationFn: () => api<LiveState>(`/live/${id}/start`, { method: 'POST' }), onSuccess: set }),
    end: useMutation({ mutationFn: () => api<LiveState>(`/live/${id}/end`, { method: 'POST' }), onSuccess: set }),
    extend: useMutation({ mutationFn: (seconds: number) => api<LiveState>(`/live/${id}/extend`, { method: 'POST', body: { seconds } }), onSuccess: set }),
    remove: useMutation({ mutationFn: () => api<void>(`/live/${id}`, { method: 'DELETE' }) }),
  };
}

// ───────────────────────── Học sinh ─────────────────────────

export const useStudentLiveList = () => useQuery({ queryKey: liveKeys.student, queryFn: () => api<LiveSessionSummary[]>('/student/live'), refetchInterval: 8_000 });

export const useStudentLive = (id: string) => useQuery({ queryKey: liveKeys.studentDetail(id), queryFn: () => api<StudentLiveView>(`/student/live/${id}`), retry: 1, refetchOnWindowFocus: false });

/**
 * Gửi bài làm lên máy chủ sau mỗi câu. Chỉ một yêu cầu chạy cùng lúc; trong lúc chờ, bản mới nhất
 * thay bản cũ (không dồn hàng). Rớt mạng thì thử lại.
 */
export function useLiveReporter(id: string) {
  const inflight = useRef(false);
  const pending = useRef<{ answers: unknown; final: boolean } | null>(null);
  const timer = useRef<number | null>(null);

  const flush = useCallback(async () => {
    if (inflight.current || !pending.current) return;
    const body = pending.current;
    pending.current = null;
    inflight.current = true;
    try {
      await api(`/student/live/${id}/progress`, { method: 'POST', body });
    } catch (e) {
      // Lỗi mạng / máy chủ bận: giữ lại để gửi lần sau (trừ khi đã có bản mới hơn). Lỗi 4xx (hết giờ…) thì bỏ.
      if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) {
        pending.current ??= body;
        if (timer.current === null) timer.current = window.setTimeout(() => ((timer.current = null), void flush()), 1500);
      }
    } finally {
      inflight.current = false;
      if (pending.current && timer.current === null) void flush();
    }
  }, [id]);

  useEffect(() => () => void (timer.current !== null && window.clearTimeout(timer.current)), []);

  return useCallback(
    (answers: unknown, final = false) => {
      // Sao chép: trình chơi còn sửa mảng của nó sau khi gọi; JSON cũng biến ô trống thành null
      const copy = JSON.parse(JSON.stringify(answers ?? null)) as unknown;
      pending.current = { answers: copy, final: final || !!pending.current?.final };
      void flush();
    },
    [flush],
  );
}

// ───────────────────────── Luồng cập nhật ─────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Nghe luồng NDJSON của phòng. Máy chủ đóng luồng định kỳ (~50 giây) → tự nối lại ngay;
 * rớt mạng → thử lại chậm dần. Phòng không còn (404/403) → gửi {t:'gone'} rồi dừng.
 */
export function useLiveStream(path: string | null, onEvent: (e: LiveEvent) => void) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    if (!path) return;
    const ac = new AbortController();
    let stop = false;
    let fails = 0;
    void (async () => {
      while (!stop) {
        try {
          await apiStream<LiveEvent>(
            path,
            {},
            (e) => {
              fails = 0;
              setConnected(true);
              if (e.t === 'gone') stop = true;
              handler.current(e);
            },
            ac.signal,
          );
        } catch (e) {
          if (ac.signal.aborted) return;
          if (e instanceof ApiError && (e.status === 404 || e.status === 403)) {
            handler.current({ t: 'gone' });
            return;
          }
          fails += 1;
          if (fails >= 2) setConnected(false);
        }
        if (stop) return;
        await sleep(fails ? Math.min(8000, 600 * 2 ** fails) : 100);
      }
    })();
    return () => {
      stop = true;
      ac.abort();
    };
  }, [path]);

  return connected;
}

/** Đồng hồ khớp giờ máy chủ: trả về Date.now() đã bù lệch, cập nhật mỗi `tick` ms. */
export function useServerClock(serverNow: string | undefined, tick = 250) {
  const offset = useRef(0);
  useEffect(() => {
    if (serverNow) offset.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), tick);
    return () => window.clearInterval(t);
  }, [tick]);
  return now + offset.current;
}

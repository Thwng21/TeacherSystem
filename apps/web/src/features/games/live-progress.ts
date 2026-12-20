'use client';

import { createContext, useContext, useEffect, useRef } from 'react';

/**
 * Báo tiến độ khi chơi trực tiếp: mỗi trình chơi gọi `report(bàiLàmHiệnTại)` sau mỗi câu.
 * Ngoài phòng thi đấu không có Provider → report là hàm rỗng, trò chơi chạy như cũ.
 */
export type LiveReporter = (answers: unknown, final?: boolean) => void;
export const LiveReportContext = createContext<LiveReporter | null>(null);

const noop: LiveReporter = () => undefined;

export function useLiveReport(): LiveReporter {
  return useContext(LiveReportContext) ?? noop;
}

/** Báo tiến độ khi `value` đổi (gom các lần gõ liên tiếp trong `delay` ms) — cho trò nộp cả bài một lần. */
export function useReportOnChange(value: unknown, delay = 700) {
  const report = useLiveReport();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(() => report(value), delay);
    return () => window.clearTimeout(t);
  }, [value, delay, report]);
}

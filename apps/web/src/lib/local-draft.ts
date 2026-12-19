'use client';

/**
 * Bản nháp lưu tạm trên máy (localStorage) trong lúc soạn: lỡ tải lại trang, mất mạng, đóng nhầm tab
 * thì mở lại vẫn còn. Xoá khi đã lưu lên máy chủ (hoặc khi nội dung trở về đúng bản đã lưu).
 */
import { useEffect, useRef } from 'react';

const PREFIX = 'teacheros:draft:';

export interface LocalDraft<T> {
  v: 1;
  /** Phiên bản trên máy chủ lúc bắt đầu sửa (vd updatedAt) — khác bản hiện tại = đề đã được lưu ở nơi khác */
  base: string;
  /** Thời điểm ghi bản nháp (ms) */
  at: number;
  data: T;
}

export function readDraft<T>(key: string): LocalDraft<T> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const d = JSON.parse(raw) as LocalDraft<T>;
    return d && d.v === 1 && d.data !== undefined ? d : null;
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, base: string, data: T) {
  try {
    const d: LocalDraft<T> = { v: 1, base, at: Date.now(), data };
    window.localStorage.setItem(PREFIX + key, JSON.stringify(d));
  } catch {
    // Hết dung lượng / trình duyệt chặn lưu: bỏ qua, vẫn soạn bình thường
  }
}

export function clearDraft(key: string) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* bỏ qua */
  }
}

/**
 * Tự ghi bản nháp khi có thay đổi chưa lưu (gom các lần gõ liên tiếp), ghi ngay khi rời / ẩn trang;
 * hết thay đổi chưa lưu thì xoá bản nháp. Đang gửi lên máy chủ thì truyền dirty = false (xoá nháp);
 * gửi lỗi → dirty lại true → bản nháp được ghi lại.
 */
export function useLocalDraft<T>(key: string | undefined, base: string, data: T, dirty: boolean, delay = 400) {
  const latest = useRef({ key, base, data, dirty });
  latest.current = { key, base, data, dirty };

  useEffect(() => {
    if (!key) return;
    if (!dirty) {
      clearDraft(key);
      return;
    }
    const t = window.setTimeout(() => writeDraft(key, base, data), delay);
    return () => window.clearTimeout(t);
  }, [key, base, data, dirty, delay]);

  useEffect(() => {
    const flush = () => {
      const l = latest.current;
      if (l.key && l.dirty) writeDraft(l.key, l.base, l.data);
    };
    const onHide = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);
}

/** "14:32 · 20/12" */
export function draftTime(at: number) {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}

import type { ApiErrorBody, AuthResponse } from '@teacheros/shared';
import { useSession } from '@/features/auth/session-store';

const BASE = '/api/v1';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: Partial<ApiErrorBody> & { errors?: { row: number; message: string }[] },
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  /** FormData (upload) — không đặt Content-Type để trình duyệt tự thêm boundary. */
  form?: FormData;
  /** Trả về Blob (tải file). */
  blob?: boolean;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Query): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const s = qs.toString();
  return `${BASE}${path}${s ? `?${s}` : ''}`;
}

async function toError(res: Response): Promise<ApiError> {
  let body: ApiErrorBody | undefined;
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    /* phản hồi không phải JSON */
  }
  const raw = body?.message;
  const message = Array.isArray(raw)
    ? raw.join('. ')
    : typeof raw === 'string'
      ? raw
      : res.status >= 500
        ? 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.'
        : 'Yêu cầu không thành công';
  return new ApiError(res.status, message, body);
}

// ───────── Refresh token: single-flight để nhiều request 401 cùng lúc chỉ refresh một lần ─────────
let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'same-origin' });
      if (!res.ok) {
        useSession.getState().clear();
        return false;
      }
      const data = (await res.json()) as AuthResponse;
      useSession.getState().setSession(data.accessToken, data.user);
      return true;
    } catch {
      useSession.getState().clear();
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

export async function api<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const token = useSession.getState().accessToken;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body,
      credentials: 'same-origin',
      signal: opts.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra mạng hoặc thử lại.');
  }

  if (res.status === 401 && !retried && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    if (await refreshSession()) return api<T>(path, opts, true);
  }
  if (!res.ok) throw await toError(res);
  if (opts.blob) return (await res.blob()) as T;
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Tải file từ API (đã xác thực) và kích hoạt hộp thoại lưu của trình duyệt. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const blob = await api<Blob>(path, { blob: true });
  saveBlob(blob, fallbackName);
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Gọi API trả về luồng NDJSON (mỗi dòng một sự kiện JSON), ví dụ trợ lý AI.
 * Lỗi trước khi luồng bắt đầu (4xx/5xx) được ném như api().
 */
export async function apiStream<E>(path: string, body: unknown, onEvent: (e: E) => void, signal?: AbortSignal, retried = false): Promise<void> {
  const token = useSession.getState().accessToken;
  const headers: Record<string, string> = { Accept: 'application/x-ndjson', 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(buildUrl(path), { method: 'POST', headers, body: JSON.stringify(body), credentials: 'same-origin', signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra mạng hoặc thử lại.');
  }
  if (res.status === 401 && !retried && (await refreshSession())) return apiStream(path, body, onEvent, signal, true);
  if (!res.ok || !res.body) throw await toError(res);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as E);
    }
  }
  if (buf.trim()) onEvent(JSON.parse(buf) as E);
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { ROLE_LABELS } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { ApiError, api, saveBlob } from '@/lib/api-client';
import { csvCell } from '@/lib/csv';
import type { AdminUser } from '@/types/api';

type Role = AdminUser['roles'][number];
export interface ResetTarget {
  id: string;
  fullName: string;
  login: string;
  roles: Role[];
}
interface Credential extends ResetTarget {
  className: string | null;
  temporaryPassword: string;
}
interface Result {
  credentials: Credential[];
  skipped: number;
  /** Có giá trị khi bị ngắt giữa chừng */
  failed?: { message: string; left: number };
}

/** Khớp RESET_BATCH ở máy chủ */
const BATCH = 25;
/** Từ số này trở lên phải gõ lại số lượng để xác nhận */
const TYPE_FROM = 10;
const ROLE_ORDER: Role[] = ['SYSTEM_ADMIN', 'OFFICE', 'TEACHER', 'STUDENT'];
const mainRole = (roles: Role[]) => ROLE_ORDER.find((r) => roles.includes(r)) ?? 'STUDENT';

export function useResetTargets() {
  return useMutation({ mutationFn: (q: { role?: string; search?: string }) => api<ResetTarget[]>('/admin/passwords/targets', { query: q }) });
}

const byRoleClassName = (a: Credential, b: Credential) =>
  ROLE_ORDER.indexOf(mainRole(a.roles)) - ROLE_ORDER.indexOf(mainRole(b.roles)) ||
  (a.className ?? '').localeCompare(b.className ?? '', 'vi', { numeric: true }) ||
  a.fullName.localeCompare(b.fullName, 'vi');

/** Xác nhận → cấp theo từng đợt → hiện mật khẩu tạm một lần để in hoặc tải về. */
export function ResetPasswordsDialog({ targets, onClose, onDone }: { targets: ResetTarget[] | null; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const [typed, setTyped] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [kept, setKept] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    setTyped('');
    setProgress(null);
    setResult(null);
    setKept(false);
  }, [targets]);

  // Đóng trang lúc này là mất mật khẩu vừa cấp
  const guard = progress !== null || (!!result?.credentials.length && !kept);
  useEffect(() => {
    if (!guard) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [guard]);

  if (!targets) return null;
  const n = targets.length;

  const run = async () => {
    if (running.current) return;
    running.current = true;
    const out: Result = { credentials: [], skipped: 0 };
    setProgress(0);
    for (let i = 0; i < n; i += BATCH) {
      try {
        const r = await api<{ credentials: Credential[]; skipped: string[] }>('/admin/passwords/reset', { method: 'POST', body: { ids: targets.slice(i, i + BATCH).map((t) => t.id) } });
        out.credentials.push(...r.credentials);
        out.skipped += r.skipped.length;
        setProgress(Math.min(n, i + BATCH));
      } catch (err) {
        out.failed = { message: err instanceof ApiError ? err.message : 'Mất kết nối tới máy chủ', left: n - i };
        break;
      }
    }
    out.credentials.sort(byRoleClassName);
    setResult(out);
    setProgress(null);
    running.current = false;
    void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
  };

  if (result) {
    const rows = result.credentials;
    const csv = () => {
      const lines = [['Vai trò', 'Lớp', 'Họ và tên', 'Đăng nhập bằng', 'Mật khẩu tạm'], ...rows.map((r) => [ROLE_LABELS[mainRole(r.roles)], r.className ?? '', r.fullName, r.login, r.temporaryPassword])];
      saveBlob(new Blob(['\ufeff' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `mat-khau-tam-${new Date().toLocaleDateString('sv')}.csv`);
    };
    return (
      <>
        <Dialog
          open
          onClose={onDone}
          size="lg"
          dismissible={false}
          title={rows.length ? `Đã cấp lại ${rows.length} mật khẩu` : 'Chưa cấp lại được mật khẩu nào'}
          description={rows.length ? 'Mật khẩu tạm chỉ hiện một lần. Hãy in hoặc tải về trước khi đóng, rồi giao tận tay từng người.' : undefined}
          footer={
            rows.length ? (
              <>
                <label className="mr-auto flex items-center gap-2 text-[13px] text-muted">
                  <input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} className="size-4 accent-navy-900" />
                  Tôi đã lưu các mật khẩu này
                </label>
                <Button variant="secondary" onClick={csv}>
                  <Download aria-hidden className="size-4" /> Tải CSV
                </Button>
                <Button variant="secondary" onClick={() => window.print()}>
                  <Printer aria-hidden className="size-4" /> In phiếu
                </Button>
                <Button onClick={onDone} disabled={!kept}>
                  Đóng
                </Button>
              </>
            ) : (
              <Button onClick={onDone}>Đóng</Button>
            )
          }
        >
          {result.failed && (
            <p role="alert" className="mb-4 border-l-2 border-critical bg-critical-soft/60 px-3 py-2 text-[13px] text-critical">
              Dừng giữa chừng: {result.failed.message}. {result.failed.left} tài khoản không có trong danh sách này, hãy chọn lại và cấp lại cho họ.
            </p>
          )}
          {result.skipped > 0 && <p className="mb-4 text-[13px] text-warning">Bỏ qua {result.skipped} tài khoản vì đã ngừng kích hoạt hoặc đã xóa.</p>}
          {rows.length > 0 && (
            <ul className="divide-y divide-ivory-200">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <span className="block font-medium">{r.fullName}</span>
                    <span className="block text-[13px] text-subtle">
                      {ROLE_LABELS[mainRole(r.roles)]}
                      {r.className && `, lớp ${r.className}`}
                    </span>
                    <span className="block break-all font-mono text-[13px]">{r.login}</span>
                  </div>
                  <span className="shrink-0 select-all font-mono text-[15px] font-semibold tracking-wider text-navy-900">{r.temporaryPassword}</span>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
        {rows.length > 0 && <Slips rows={rows} />}
      </>
    );
  }

  const busy = progress !== null;
  const mustType = n >= TYPE_FROM;
  const groups = ROLE_ORDER.map((r) => [r, targets.filter((t) => mainRole(t.roles) === r).length] as const).filter(([, c]) => c > 0);
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={n === 1 ? 'Cấp lại mật khẩu?' : `Cấp lại mật khẩu cho ${n} tài khoản?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button onClick={run} loading={busy} disabled={mustType && typed.trim() !== String(n)}>
            Cấp lại mật khẩu
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-sm">
        {n === 1 ? (
          <p>
            <b>{targets[0].fullName || targets[0].login}</b> ({targets[0].login})
          </p>
        ) : (
          <p>
            Gồm {groups.map(([r, c]) => `${c} ${ROLE_LABELS[r].toLowerCase()}`).join(', ')}.
          </p>
        )}
        <p className="text-muted">Mật khẩu cũ không dùng được nữa và mọi thiết bị bị đăng xuất, kể cả người đang làm bài. Hệ thống tạo mật khẩu tạm; lần đăng nhập tới phải đặt mật khẩu mới.</p>
        {mustType && (
          <label className="grid gap-1.5">
            <span>
              Gõ <b>{n}</b> để xác nhận
            </span>
            <Input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} autoComplete="off" />
          </label>
        )}
        {busy && n > BATCH && (
          <p role="status" className="font-medium">
            Đã xong {progress}/{n}. Đừng đóng trang này.
          </p>
        )}
      </div>
    </Dialog>
  );
}

const WHERE: Record<Role, [path: string, tab: string]> = {
  SYSTEM_ADMIN: ['/quan-tri/dang-nhap', ''],
  OFFICE: ['/login', 'Nhân viên'],
  TEACHER: ['/login', 'Giáo viên'],
  STUDENT: ['/login', 'Học sinh'],
};

/** Phiếu cắt rời, mỗi người một ô */
function Slips({ rows }: { rows: Credential[] }) {
  return createPortal(
    <div className="print-area hidden bg-white p-6 text-black">
      <div className="grid grid-cols-2">
        {rows.map((r) => {
          const role = mainRole(r.roles);
          const [path, tab] = WHERE[role];
          return (
            <div key={r.id} className="break-inside-avoid border border-dashed border-gray-400 p-4">
              <div className="text-[12px] text-gray-600">
                {ROLE_LABELS[role]}
                {r.className && `, lớp ${r.className}`}
              </div>
              <div className="mt-1 text-[15px] font-semibold">{r.fullName}</div>
              <div className="mt-2 text-[13px]">Đăng nhập bằng</div>
              <div className="break-all font-mono text-[14px] font-bold">{r.login}</div>
              <div className="mt-1 text-[13px]">Mật khẩu tạm</div>
              <div className="font-mono text-[15px] font-bold tracking-wider">{r.temporaryPassword}</div>
              <p className="mt-2 text-[11px] leading-4 text-gray-600">
                Vào {window.location.origin}
                {path}
                {tab && `, chọn “${tab}”`}. Lần đầu đăng nhập sẽ đặt mật khẩu mới. Không cho người khác xem phiếu này.
              </p>
            </div>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}

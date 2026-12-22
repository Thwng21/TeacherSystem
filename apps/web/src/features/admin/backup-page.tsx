'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudUpload, DatabaseBackup, Download, FileWarning, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Figure, PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { api, ApiError, downloadFile } from '@/lib/api-client';
import { dateTime, relativeTime } from '@/lib/format';
import { formatBytes } from './content-api';

type StorageKind = 'local' | 'supabase';

interface BackupStatus {
  items: { name: string; size: number; createdAt: string }[];
  automatic: boolean;
  storage: StorageKind;
  keep: number;
  running: boolean;
  lastError: { at: string; message: string } | null;
}

interface StorageCheck {
  kind: StorageKind;
  total: number;
  stored: number;
  localOnly: number;
  moved: number;
  missing: { id: string; name: string; createdAt: string }[];
  missingCount: number;
}

type Verify = { ok: true; createdAt: string; migration: string | null; rows: number } | { ok: false; message: string };

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const DAY = 24 * 3600 * 1000;

export function AdminBackupPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Quản trị hệ thống"
        title="Sao lưu & kho tệp"
        description="Bảo vệ dữ liệu: bản sao database mỗi ngày, và kiểm tra ảnh đề, bài nộp, học liệu có còn nguyên trong kho không."
      />
      <div className="mt-6 grid gap-10 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <BackupSection />
        <StorageSection />
      </div>
    </div>
  );
}

function BackupSection() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'backups'], queryFn: () => api<BackupStatus>('/admin/backups') });
  const create = useMutation({
    mutationFn: () => api<{ name: string; rows: number; size: number }>('/admin/backups', { method: 'POST' }),
    onSuccess: (r) => toast.success(`Đã sao lưu ${r.rows.toLocaleString('vi-VN')} dòng dữ liệu (${formatBytes(r.size)})`),
    onError: (e) => toast.error(message(e, 'Không sao lưu được')),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['admin', 'backups'] }),
  });
  const [checked, setChecked] = useState<Record<string, Verify | 'checking'>>({});
  const [downloading, setDownloading] = useState<string | null>(null);

  const verify = async (name: string) => {
    setChecked((c) => ({ ...c, [name]: 'checking' }));
    try {
      const r = await api<Verify>(`/admin/backups/${name}/verify`, { method: 'POST' });
      setChecked((c) => ({ ...c, [name]: r }));
    } catch (e) {
      setChecked((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== name)));
      toast.error(message(e, 'Không kiểm tra được bản sao lưu'));
    }
  };

  const download = async (name: string) => {
    setDownloading(name);
    try {
      await downloadFile(`/admin/backups/${name}`, name);
    } catch (e) {
      toast.error(message(e, 'Không tải được bản sao lưu'));
    } finally {
      setDownloading(null);
    }
  };

  const newest = q.data?.items[0];
  // Chưa tự động thì chưa thể coi là an toàn, dù vừa có một bản tạo tay
  const stale = !q.data?.automatic || !newest || Date.now() - new Date(newest.createdAt).getTime() > 2 * DAY;

  return (
    <section className="min-w-0" aria-labelledby="sao-luu">
      <SectionRule
        id="sao-luu"
        title="Bản sao lưu database"
        aside={
          <Button size="sm" onClick={() => create.mutate()} loading={create.isPending} disabled={!q.isSuccess}>
            <DatabaseBackup aria-hidden className="size-4" /> Sao lưu ngay
          </Button>
        }
      />
      {q.isPending && <ListSkeleton rows={5} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && (
        <>
          <div className={`rounded-sm border p-4 ${stale ? 'border-warning/40 bg-warning-soft' : 'border-positive/30 bg-positive-soft'}`}>
            <p className={`font-medium ${stale ? 'text-warning' : 'text-positive'}`}>
              {newest ? `Bản mới nhất: ${relativeTime(newest.createdAt)}` : 'Chưa có bản sao lưu nào'}
            </p>
            <p className="mt-1 text-[13px] text-muted">
              {q.data.automatic
                ? `Hệ thống tự sao lưu mỗi 24 giờ và giữ ${q.data.keep} bản mới nhất. Mỗi bản được đọc lại để kiểm tra ngay sau khi ghi.`
                : 'Chưa bật tự động: cần nối kho Supabase trên máy chủ (xem hướng dẫn bên dưới). Bản tạo bằng tay lúc này nằm trên đĩa máy chủ, hãy tải về máy ngay.'}
            </p>
            {q.data.lastError && (
              <p role="alert" className="mt-2 text-[13px] text-critical">
                Lần sao lưu lúc {dateTime(q.data.lastError.at)} bị lỗi: {q.data.lastError.message}
              </p>
            )}
          </div>

          {q.data.items.length === 0 ? (
            <EmptyState className="mt-5" icon={<DatabaseBackup />} title="Danh sách trống" description="Bấm “Sao lưu ngay” để tạo bản đầu tiên, rồi tải về máy tính của thầy cô." />
          ) : (
            <ul className="mt-4 divide-y divide-ivory-200 border-y border-ivory-200">
              {q.data.items.map((b) => {
                const v = checked[b.name];
                return (
                  <li key={b.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <div className="min-w-0 flex-1 basis-52">
                      <div className="tabular font-medium text-ink">{dateTime(b.createdAt)}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-subtle">
                        <span className="tabular">{formatBytes(b.size)}</span>
                        <span aria-hidden>·</span>
                        {!v && <span>{relativeTime(b.createdAt)}</span>}
                        {v === 'checking' && <span>Đang đọc toàn bộ…</span>}
                        {v && v !== 'checking' && (v.ok ? <Badge tone="positive">Nguyên vẹn · {v.rows.toLocaleString('vi-VN')} dòng</Badge> : <Badge tone="critical">{v.message}</Badge>)}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => void verify(b.name)} loading={v === 'checking'}>
                        <ShieldCheck aria-hidden className="size-4" /> Kiểm tra
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => void download(b.name)} loading={downloading === b.name}>
                        <Download aria-hidden className="size-4" /> Tải về
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-5 space-y-2 border-l-2 border-ivory-300 pl-4 text-[13px] text-muted">
            <p>
              <b className="text-ink">Nên tải một bản về máy mỗi tháng.</b> Bản trên đám mây nằm cùng dự án Supabase với database, nên không giúp được nếu cả dự án bị xóa.
            </p>
            <p>Tệp chứa họ tên, điểm và mật khẩu đã mã hóa của mọi người. Hãy giữ kín, không gửi qua nhóm chat. Ảnh và tệp đính kèm nằm ở kho tệp, không có trong bản này.</p>
            <p>Khôi phục chỉ chạy được vào một database trống, để không bao giờ ghi đè dữ liệu đang dùng. Các bước có trong README, mục “Sao lưu”.</p>
          </div>
        </>
      )}
    </section>
  );
}

function StorageSection() {
  const qc = useQueryClient();
  const key = ['admin', 'storage'];
  const q = useQuery({ queryKey: key, queryFn: () => api<StorageCheck>('/admin/storage') });
  const move = useMutation({
    mutationFn: () => api<StorageCheck>('/admin/storage/migrate', { method: 'POST' }),
    onSuccess: (r) => {
      qc.setQueryData(key, r);
      toast.success(`Đã chuyển ${r.moved} tệp lên đám mây`);
    },
    onError: (e) => toast.error(message(e, 'Không chuyển được tệp')),
  });

  return (
    <section className="min-w-0" aria-labelledby="kho-tep">
      <SectionRule id="kho-tep" title="Kho tệp" aside={q.data && <Badge tone={q.data.kind === 'supabase' ? 'positive' : 'warning'}>{q.data.kind === 'supabase' ? 'Supabase Storage' : 'Đĩa máy chủ'}</Badge>} />
      {q.isPending && <ListSkeleton rows={4} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isSuccess && (
        <>
          <Figure label="Tệp đã tải lên" value={q.data.total} />
          <Figure label="Còn nguyên trong kho" value={q.data.stored} />
          {q.data.kind === 'supabase' && <Figure label="Chờ chuyển lên đám mây" note="Tệp cũ còn trên đĩa máy chủ" value={q.data.localOnly} tone={q.data.localOnly ? 'warning' : undefined} />}
          <Figure label="Đã mất nội dung" note="Còn tên trong database nhưng kho không có tệp" value={q.data.missingCount} tone={q.data.missingCount ? 'critical' : undefined} />

          {q.data.localOnly > 0 && (
            <Button className="mt-4" onClick={() => move.mutate()} loading={move.isPending}>
              <CloudUpload aria-hidden className="size-4" /> Chuyển {q.data.localOnly} tệp lên đám mây
            </Button>
          )}

          {q.data.missingCount > 0 && (
            <details className="mt-4 rounded-sm border border-ivory-300 bg-white p-3">
              <summary className="cursor-pointer text-[13px] font-medium text-critical">
                <FileWarning aria-hidden className="mr-1.5 inline size-4" />
                Xem tệp đã mất
              </summary>
              <ul className="mt-2 max-h-72 divide-y divide-ivory-200 overflow-y-auto text-[13px]">
                {q.data.missing.map((f) => (
                  <li key={f.id} className="flex justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate">{f.name}</span>
                    <span className="shrink-0 text-subtle">{dateTime(f.createdAt)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[12px] text-subtle">Tệp mất cần được tải lên lại. Nếu đang chạy trên máy cá nhân, tệp có thể vẫn nằm ở máy chủ chính.</p>
            </details>
          )}

          {q.data.kind === 'local' && (
            <div className="mt-5 rounded-sm border border-warning/40 bg-warning-soft p-4 text-[13px] text-muted">
              <p className="font-medium text-warning">Tệp có thể mất khi máy chủ khởi động lại</p>
              <p className="mt-1">Render không giữ đĩa giữa các lần triển khai (trừ khi gắn Persistent Disk). Nối Supabase Storage theo các bước:</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                <li>
                  Trong Supabase, vào <b>Storage → New bucket</b>, đặt tên <code>teacheros</code>, để <b>Public bucket tắt</b>.
                </li>
                <li>
                  Vào <b>Project Settings → API Keys</b>, chép khóa <code>service_role</code>. Khóa này có toàn quyền, chỉ dán vào máy chủ.
                </li>
                <li>
                  Trong Render, mục <b>Environment</b>, thêm <code>SUPABASE_URL</code>, <code>SUPABASE_SERVICE_ROLE_KEY</code> và <code>STORAGE_BUCKET=teacheros</code>.
                </li>
                <li>Lưu lại để Render khởi động lại, rồi mở lại trang này.</li>
              </ol>
            </div>
          )}
        </>
      )}
    </section>
  );
}

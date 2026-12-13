'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { ErrorState } from '@/components/ui/states';
import { ApiError } from '@/lib/api-client';
import type { AdminUser } from '@/types/api';
import { useDeleteUser, useDeletionPreview, type DeletionPreview } from './api';

const COUNT_LABELS: [keyof DeletionPreview['counts'], string][] = [
  ['assignments', 'bài tập / bài kiểm tra đã giao'],
  ['questions', 'câu hỏi trong ngân hàng'],
  ['lessonPlans', 'giáo án'],
  ['practices', 'bài thực hành'],
  ['resources', 'tài liệu'],
  ['files', 'tệp đã tải lên'],
  ['submissions', 'bài làm đã nộp'],
  ['attendance', 'lượt điểm danh'],
];

/** Xoá vĩnh viễn: xem trước phạm vi → gõ lại email / tên đăng nhập để xác nhận. */
export function DeleteUserDialog({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const preview = useDeletionPreview(user?.id ?? null);
  const del = useDeleteUser();
  const [confirm, setConfirm] = useState('');
  const [deleteClasses, setDeleteClasses] = useState(true);
  const [deleteStudents, setDeleteStudents] = useState(true);

  useEffect(() => {
    if (user) {
      setConfirm('');
      setDeleteClasses(true);
      setDeleteStudents(true);
    }
  }, [user]);

  const p = preview.data;
  const login = p?.login ?? user?.email ?? user?.username ?? '';
  const matches = !!login && confirm.trim().toLowerCase() === login.toLowerCase();
  const isStudent = p?.roles.length === 1 && p.roles[0] === 'STUDENT';
  const counts = p ? COUNT_LABELS.filter(([k]) => p.counts[k] > 0) : [];

  const submit = async () => {
    if (!user || !matches) return;
    try {
      const r = await del.mutateAsync({ id: user.id, confirm: confirm.trim(), deleteClasses, deleteStudents: deleteClasses && deleteStudents });
      const extra = [r.deleted > 1 && `${r.deleted - 1} tài khoản học sinh`, r.classes > 0 && `${r.classes} lớp`].filter(Boolean).join(', ');
      toast.success(`Đã xoá vĩnh viễn tài khoản ${login}${extra ? ` (kèm ${extra})` : ''}`);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không xoá được tài khoản');
    }
  };

  return (
    <Dialog
      open={!!user}
      onClose={onClose}
      title="Xoá vĩnh viễn tài khoản"
      dismissible={!del.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={del.isPending}>
            Huỷ
          </Button>
          <Button variant="danger" onClick={submit} loading={del.isPending} disabled={!matches || !p}>
            Xoá vĩnh viễn
          </Button>
        </>
      }
    >
      {preview.isPending && <p className="text-sm text-muted">Đang kiểm tra dữ liệu của tài khoản…</p>}
      {preview.isError && <ErrorState error={preview.error} onRetry={() => preview.refetch()} />}
      {p && (
        <div className="grid gap-4 text-sm">
          <div className="flex gap-3 rounded-lg border border-critical/30 bg-critical-soft/60 p-3 text-critical">
            <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              Xoá <b>{p.fullName ?? login}</b> ({login}) cùng toàn bộ dữ liệu của tài khoản này. <b>Không thể khôi phục.</b>
              {' '}Nếu chỉ muốn chặn đăng nhập, hãy dùng “Ngừng kích hoạt”.
            </p>
          </div>

          {counts.length > 0 ? (
            <div>
              <p className="font-medium text-ink">Dữ liệu sẽ bị xoá theo:</p>
              <ul className="mt-1.5 grid gap-1 text-muted sm:grid-cols-2">
                {counts.map(([k, label]) => (
                  <li key={k}>
                    • <b className="text-ink">{p.counts[k]}</b> {label}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-muted">Tài khoản này chưa có dữ liệu bài tập, giáo án hay bài làm.</p>
          )}

          {!isStudent && p.soleClasses.length > 0 && (
            <div className="rounded-lg border border-ivory-300 bg-ivory-50 p-3">
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={deleteClasses} onChange={(e) => setDeleteClasses(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-critical" />
                <span>
                  Xoá luôn <b>{p.soleClasses.length} lớp</b> chỉ giáo viên này phụ trách:{' '}
                  <span className="text-muted">{p.soleClasses.map((c) => `${c.name} (${c.students} HS)`).join(', ')}</span>
                </span>
              </label>
              {deleteClasses && p.classOnlyStudents > 0 && (
                <label className="mt-2 flex items-start gap-2 pl-6">
                  <input type="checkbox" checked={deleteStudents} onChange={(e) => setDeleteStudents(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-critical" />
                  <span>
                    Xoá luôn <b>{p.classOnlyStudents} tài khoản học sinh</b> chỉ học ở các lớp đó (học sinh còn học lớp khác được giữ lại)
                  </span>
                </label>
              )}
              {!deleteClasses && <p className="mt-2 pl-6 text-[13px] text-muted">Các lớp được giữ lại nhưng sẽ không còn giáo viên phụ trách.</p>}
            </div>
          )}
          {!isStudent && p.sharedClasses > 0 && (
            <p className="text-[13px] text-muted">{p.sharedClasses} lớp có giáo viên khác cùng dạy sẽ được giữ nguyên.</p>
          )}

          <label className="grid gap-1.5">
            <span>
              Gõ <b className="select-all font-mono">{login}</b> để xác nhận
            </span>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" spellCheck={false} aria-label="Xác nhận email hoặc tên đăng nhập" />
          </label>
        </div>
      )}
    </Dialog>
  );
}

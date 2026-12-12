'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Select } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { ApiError } from '@/lib/api-client';
import type { ClassDetail, ClassTeacher } from '@/types/api';
import { useAssignTeacher, useTeachers, useUnassignTeacher } from './api';

const ROLE_LABEL = { SUBJECT_TEACHER: 'Bộ môn', HOMEROOM_TEACHER: 'Chủ nhiệm' } as const;

/** Giáo viên phụ trách lớp. Phân công/gỡ chỉ dành cho quản trị (API cũng chặn). */
export function TeachersPanel({ klass, canManage }: { klass: ClassDetail; canManage: boolean }) {
  const teachers = useTeachers(canManage);
  const assign = useAssignTeacher(klass.id);
  const unassign = useUnassignTeacher(klass.id);
  const [teacherId, setTeacherId] = useState('');
  const [role, setRole] = useState<'SUBJECT_TEACHER' | 'HOMEROOM_TEACHER'>('SUBJECT_TEACHER');
  const [removing, setRemoving] = useState<ClassTeacher | null>(null);

  const doAssign = async () => {
    try {
      await assign.mutateAsync({ teacherId, role });
      toast.success('Đã phân công giáo viên');
      setTeacherId('');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không phân công được');
    }
  };

  return (
    <section aria-labelledby="class-teachers">
      <SectionRule id="class-teachers" title="Giáo viên phụ trách" />
      {klass.teachers.length === 0 ? (
        <p className="text-[13px] text-muted">Chưa phân công giáo viên.</p>
      ) : (
        <ul>
          {klass.teachers.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 border-b border-ivory-200 py-2 last:border-0">
              <span>
                <span className="block font-medium">{t.name}</span>
                <span className="text-[12px] text-subtle">
                  {ROLE_LABEL[t.role]} · {t.subject}
                </span>
              </span>
              {canManage && (
                <Button variant="ghost" size="sm" aria-label={`Gỡ phân công ${t.name}`} onClick={() => setRemoving(t)} className="px-2">
                  <X aria-hidden className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <div className="mt-3 flex flex-col gap-2">
          <Select aria-label="Chọn giáo viên" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="h-9 text-[13px]">
            <option value="">{teachers.isPending ? 'Đang tải…' : 'Chọn giáo viên để phân công'}</option>
            {teachers.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.displayName ?? t.fullName} ({t.email})
              </option>
            ))}
          </Select>
          <div className="flex gap-2">
            <Select aria-label="Vai trò" value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="h-9 text-[13px]">
              <option value="SUBJECT_TEACHER">Bộ môn</option>
              <option value="HOMEROOM_TEACHER">Chủ nhiệm</option>
            </Select>
            <Button size="sm" variant="secondary" className="h-9" disabled={!teacherId} loading={assign.isPending} onClick={doAssign}>
              Phân công
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Gỡ phân công giáo viên?"
        description={removing && `${removing.name} sẽ không còn truy cập được lớp ${klass.name}. Lịch sử phân công vẫn được lưu.`}
        confirmLabel="Gỡ phân công"
        tone="danger"
        loading={unassign.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await unassign.mutateAsync(removing.id);
            toast.success('Đã gỡ phân công');
            setRemoving(null);
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Không gỡ được');
          }
        }}
      />
    </section>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { useClasses } from '@/features/classes/api';
import { ApiError } from '@/lib/api-client';
import { useTransferStudent } from './api';

/** Chuyển lớp trong cùng năm học. Lịch sử lớp cũ được giữ lại (TRANSFERRED). */
export function TransferDialog({
  student,
  from,
  onClose,
}: {
  student: { id: string; fullName: string } | null;
  from: { id: string; name: string; academicYearId: string; gradeLevel: number };
  onClose: () => void;
}) {
  const classes = useClasses({ academicYearId: from.academicYearId });
  const transfer = useTransferStudent();
  const [toId, setToId] = useState('');
  const options = (classes.data?.items ?? []).filter((c) => c.id !== from.id).sort((a, b) => Math.abs(a.gradeLevel - from.gradeLevel) - Math.abs(b.gradeLevel - from.gradeLevel));

  useEffect(() => setToId(''), [student]);

  const submit = async () => {
    if (!student || !toId) return;
    try {
      const res = await transfer.mutateAsync({ id: student.id, fromClassId: from.id, toClassId: toId });
      toast.success(`Đã chuyển ${student.fullName} sang lớp ${res.to.name}`);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không chuyển được lớp');
    }
  };

  return (
    <Dialog
      open={!!student}
      onClose={onClose}
      size="sm"
      title="Chuyển lớp"
      description={student && `${student.fullName} sẽ rời lớp ${from.name}. Lịch sử học tập ở lớp cũ vẫn được giữ.`}
      dismissible={!transfer.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={transfer.isPending}>
            Hủy
          </Button>
          <Button onClick={submit} disabled={!toId} loading={transfer.isPending}>
            Chuyển lớp
          </Button>
        </>
      }
    >
      {classes.isSuccess && options.length === 0 ? (
        <p className="text-[13px] text-muted">Không có lớp nào khác (thầy/cô được phân công) trong cùng năm học để chuyển đến.</p>
      ) : (
        <Field label="Chuyển đến lớp" required>
          {(p) => (
            <Select {...p} value={toId} onChange={(e) => setToId(e.target.value)} disabled={classes.isPending}>
              <option value="">{classes.isPending ? 'Đang tải…' : 'Chọn lớp'}</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.studentCount} học sinh
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
    </Dialog>
  );
}

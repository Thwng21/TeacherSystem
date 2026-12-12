'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import type { ClassDetail } from '@/types/api';
import { useAcademicYears, useUpdateClass } from './api';

const schema = z.object({
  name: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ' '))
    .pipe(z.string().min(1, 'Nhập tên lớp').max(60, 'Tên lớp tối đa 60 ký tự')),
  termId: z.string(),
  room: z.string().trim().max(40),
  description: z.string().trim().max(500),
});

export function EditClassDialog({ klass, open, onClose }: { klass: ClassDetail; open: boolean; onClose: () => void }) {
  const update = useUpdateClass(klass.id);
  const years = useAcademicYears();
  const terms = years.data?.find((y) => y.id === klass.academicYear.id)?.terms ?? [];
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema) });
  const { errors } = form.formState;

  useEffect(() => {
    if (open) form.reset({ name: klass.name, termId: klass.term?.id ?? '', room: klass.room ?? '', description: klass.description ?? '' });
  }, [open, klass, form]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await update.mutateAsync({ ...v, termId: v.termId || null });
      toast.success('Đã lưu thông tin lớp');
      onClose();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 400)) form.setError('name', { message: err.message });
      else toast.error(err instanceof ApiError ? err.message : 'Không lưu được');
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Sửa thông tin lớp ${klass.name}`}
      dismissible={!update.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="edit-class" loading={update.isPending}>
            Lưu
          </Button>
        </>
      }
    >
      <form id="edit-class" onSubmit={onSubmit} noValidate className="grid gap-4">
        <Field label="Tên lớp" error={errors.name?.message} required>
          {(p) => <Input {...p} {...form.register('name')} />}
        </Field>
        <Field label="Học kỳ" required>
          {(p) => (
            <Select {...p} {...form.register('termId')}>
              <option value="">Cả năm học</option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Phòng học mặc định" error={errors.room?.message}>
          {(p) => <Input {...p} {...form.register('room')} />}
        </Field>
        <Field label="Ghi chú" error={errors.description?.message}>
          {(p) => <Textarea {...p} {...form.register('description')} rows={3} />}
        </Field>
      </form>
    </Dialog>
  );
}

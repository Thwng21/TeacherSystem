'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { GRADE_LEVELS } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import { useArea } from '@/lib/use-area';
import type { AcademicYear } from '@/types/api';
import { useCreateClass } from './api';

const schema = z
  .object({
    academicYearId: z.string().uuid('Chọn năm học'),
    name: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, ' '))
      .pipe(z.string().min(1, 'Nhập tên lớp').max(60, 'Tên lớp tối đa 60 ký tự')),
    gradeLevel: z.coerce.number().int().min(6).max(12),
    termId: z.string(),
    room: z.string().trim().max(40).optional(),
    description: z.string().trim().max(500).optional(),
  });

type Values = z.input<typeof schema>;

export function CreateClassDialog({
  open,
  onClose,
  years,
  defaultYearId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  years: AcademicYear[];
  defaultYearId?: string;
  onCreated?: (id: string) => void;
}) {
  const create = useCreateClass();
  const { office } = useArea();
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { academicYearId: defaultYearId ?? '', name: '', gradeLevel: 6, termId: '', room: '', description: '' },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (open) form.reset({ academicYearId: defaultYearId ?? years[0]?.id ?? '', name: '', gradeLevel: 6, termId: '', room: '', description: '' });
  }, [open, defaultYearId, years, form]);

  // Học kỳ theo năm học đang chọn; mặc định học kỳ đang diễn ra (nếu có)
  const yearId = form.watch('academicYearId');
  const terms = years.find((y) => y.id === yearId)?.terms ?? [];
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const current = terms.find((t) => t.startDate.slice(0, 10) <= today && t.endDate.slice(0, 10) >= today);
    form.setValue('termId', current?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearId, open]);

  // Gợi ý khối từ tên lớp khi giáo viên gõ "7A2"
  const name = form.watch('name');
  useEffect(() => {
    const g = Number(/^\s*(\d{1,2})/.exec(name ?? '')?.[1]);
    if (g >= 6 && g <= 12) form.setValue('gradeLevel', g);
  }, [name, form]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      const created = await create.mutateAsync({ ...v, termId: v.termId || null, room: v.room || undefined, description: v.description || undefined });
      toast.success(`Đã tạo lớp ${created.name}`);
      onClose();
      onCreated?.(created.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) form.setError('name', { message: err.message });
      else toast.error(err instanceof ApiError ? err.message : 'Không tạo được lớp');
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tạo lớp mới"
      description={office ? 'Tạo xong thì phân công giáo viên ngay trong trang của lớp.' : 'Thầy/cô sẽ tự động là giáo viên bộ môn của lớp này.'}
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="create-class" loading={create.isPending}>
            Tạo lớp
          </Button>
        </>
      }
    >
      <form id="create-class" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Năm học" error={errors.academicYearId?.message} required className="sm:col-span-2">
          {(p) => (
            <Select {...p} {...form.register('academicYearId')}>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                  {y.isCurrent ? ' (hiện hành)' : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Tên lớp" error={errors.name?.message} hint="Đặt tên tùy ý: 6A1, 10 Tin, CLB Lập trình, Bồi dưỡng HSG…" required>
          {(p) => <Input {...p} {...form.register('name')} autoComplete="off" />}
        </Field>
        <Field label="Khối" error={errors.gradeLevel?.message} required>
          {(p) => (
            <Select {...p} {...form.register('gradeLevel')}>
              {GRADE_LEVELS.map((g) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Học kỳ" required hint="Lớp chỉ học một học kỳ (VD: lớp HK II) hoặc học cả năm." className="sm:col-span-2">
          {(p) => (
            <Select {...p} {...form.register('termId')}>
              <option value="">Cả năm học</option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.startDate.slice(8, 10)}/{t.startDate.slice(5, 7)} – {t.endDate.slice(8, 10)}/{t.endDate.slice(5, 7)})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Phòng học mặc định" error={errors.room?.message} className="sm:col-span-2">
          {(p) => <Input {...p} {...form.register('room')} placeholder="VD: Phòng Tin 1" />}
        </Field>
        <Field label="Ghi chú" error={errors.description?.message} className="sm:col-span-2">
          {(p) => <Textarea {...p} {...form.register('description')} rows={3} />}
        </Field>
      </form>
    </Dialog>
  );
}

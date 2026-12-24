'use client';

import { useEffect, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import type { EnrollResult } from '@/types/api';
import { useAddStudent } from './api';

const schema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ tên quá ngắn')
    .max(120)
    .regex(/^[\p{L}\p{M}\p{N}' .-]+$/u, 'Họ tên chỉ gồm chữ, số và khoảng trắng'),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['', 'MALE', 'FEMALE', 'OTHER']).optional(),
  parentName: z.string().trim().max(120).optional(),
  parentPhone: z
    .string()
    .trim()
    .refine((v) => !v || /^(\+?84|0)?\d{9,10}$/.test(v.replace(/[\s.()-]/g, '')), 'Số điện thoại gồm 10 số, ví dụ 0912345678')
    .optional(),
  studentCode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^([A-Z0-9]{3,32})?$/, 'Mã học sinh gồm 3–32 chữ hoặc số'))
    .optional(),
});
type Values = z.input<typeof schema>;

export function AddStudentDialog({
  open,
  onClose,
  classId,
  className,
  title,
  intro,
  onResult,
}: {
  open: boolean;
  onClose: () => void;
  classId: string;
  className: string;
  title?: string;
  /** Nội dung đặt trên biểu mẫu */
  intro?: ReactNode;
  onResult: (r: EnrollResult) => void;
}) {
  const add = useAddStudent(classId);
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: '', dateOfBirth: '', gender: '', parentName: '', parentPhone: '', studentCode: '' },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (open) form.reset();
  }, [open, form]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      const res = await add.mutateAsync({
        fullName: v.fullName,
        dateOfBirth: v.dateOfBirth || undefined,
        gender: v.gender || undefined,
        studentCode: v.studentCode || undefined,
        contact: v.parentName || v.parentPhone ? { guardians: [{ relation: '', name: v.parentName ?? '', phone: v.parentPhone ?? '' }] } : undefined,
      });
      onClose();
      if (res.skipped.length) toast.info(`${res.skipped[0].fullName} đã có trong lớp ${className}.`);
      else if (res.enrolled.length) toast.success(`Đã ghi danh ${res.enrolled[0].fullName} (tài khoản sẵn có) vào lớp ${className}.`);
      onResult(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thêm được học sinh');
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title ?? `Thêm học sinh vào lớp ${className}`}
      description="Hệ thống tạo tài khoản và mật khẩu tạm cho học sinh mới."
      dismissible={!add.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={add.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="add-student" loading={add.isPending}>
            Thêm học sinh
          </Button>
        </>
      }
    >
      {intro}
      <form id="add-student" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Họ và tên" error={errors.fullName?.message} required className="sm:col-span-2">
          {(p) => <Input {...p} {...form.register('fullName')} autoComplete="off" />}
        </Field>
        <Field label="Ngày sinh" error={errors.dateOfBirth?.message}>
          {(p) => <Input {...p} {...form.register('dateOfBirth')} type="date" />}
        </Field>
        <Field label="Giới tính" error={errors.gender?.message}>
          {(p) => (
            <Select {...p} {...form.register('gender')}>
              <option value="">Không ghi</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </Select>
          )}
        </Field>
        <Field label="Phụ huynh" error={errors.parentName?.message}>
          {(p) => <Input {...p} {...form.register('parentName')} autoComplete="off" />}
        </Field>
        <Field label="SĐT phụ huynh" error={errors.parentPhone?.message}>
          {(p) => <Input {...p} {...form.register('parentPhone')} type="tel" inputMode="tel" autoComplete="off" />}
        </Field>
        <Field
          label="Mã học sinh có sẵn"
          error={errors.studentCode?.message}
          hint="Để trống để tự sinh. Nhập mã của học sinh đã có tài khoản (năm trước) để ghi danh vào lớp mà không tạo tài khoản mới."
          className="sm:col-span-2"
        >
          {(p) => <Input {...p} {...form.register('studentCode')} autoComplete="off" className="uppercase tracking-wider" />}
        </Field>
      </form>
    </Dialog>
  );
}

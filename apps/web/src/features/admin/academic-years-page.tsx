'use client';

import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useAcademicYears } from '@/features/classes/api';
import { ApiError } from '@/lib/api-client';
import { shortDate } from '@/lib/format';
import { useCreateAcademicYear, useCreateSchool, useSchools, useSetCurrentYear } from './api';

const yearSchema = z
  .object({
    name: z.string().regex(/^\d{4}-\d{4}$/, 'Dạng 2026-2027'),
    startDate: z.string().min(1, 'Chọn ngày'),
    endDate: z.string().min(1, 'Chọn ngày'),
    isCurrent: z.boolean(),
    terms: z.array(z.object({ name: z.string().trim().min(1, 'Nhập tên'), startDate: z.string().min(1), endDate: z.string().min(1) })).max(4),
  })
  .refine((v) => v.endDate > v.startDate, { path: ['endDate'], message: 'Phải sau ngày bắt đầu' });
type YearValues = z.infer<typeof yearSchema>;

function defaultsFor(startYear: number): YearValues {
  return {
    name: `${startYear}-${startYear + 1}`,
    startDate: `${startYear}-09-05`,
    endDate: `${startYear + 1}-05-31`,
    isCurrent: false,
    terms: [
      { name: 'Học kỳ I', startDate: `${startYear}-09-05`, endDate: `${startYear + 1}-01-16` },
      { name: 'Học kỳ II', startDate: `${startYear + 1}-01-18`, endDate: `${startYear + 1}-05-31` },
    ],
  };
}

function CreateYearDialog({ open, onClose, schoolId, nextStart }: { open: boolean; onClose: () => void; schoolId: string; nextStart: number }) {
  const create = useCreateAcademicYear();
  const form = useForm<YearValues>({ resolver: zodResolver(yearSchema), defaultValues: defaultsFor(nextStart) });
  const terms = useFieldArray({ control: form.control, name: 'terms' });
  const { errors } = form.formState;
  useEffect(() => {
    if (open) form.reset(defaultsFor(nextStart));
  }, [open, nextStart, form]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await create.mutateAsync({ ...v, schoolId, terms: v.terms.map((t, i) => ({ ...t, order: i + 1 })) });
      toast.success(`Đã tạo năm học ${v.name}`);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không tạo được năm học');
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Tạo năm học"
      description="Ngày gợi ý theo khung năm học phổ biến; điều chỉnh theo kế hoạch của trường."
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="create-year" loading={create.isPending}>
            Tạo năm học
          </Button>
        </>
      }
    >
      <form id="create-year" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-3">
        <Field label="Năm học" error={errors.name?.message} required>
          {(p) => <Input {...p} {...form.register('name')} />}
        </Field>
        <Field label="Bắt đầu" error={errors.startDate?.message} required>
          {(p) => <Input {...p} type="date" {...form.register('startDate')} />}
        </Field>
        <Field label="Kết thúc" error={errors.endDate?.message} required>
          {(p) => <Input {...p} type="date" {...form.register('endDate')} />}
        </Field>
        <div className="sm:col-span-3">
          <SectionRule title="Học kỳ" />
          {terms.fields.map((f, i) => (
            <div key={f.id} className="mb-2 grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
              <Input aria-label={`Tên học kỳ ${i + 1}`} {...form.register(`terms.${i}.name`)} />
              <Input aria-label={`Bắt đầu học kỳ ${i + 1}`} type="date" {...form.register(`terms.${i}.startDate`)} />
              <Input aria-label={`Kết thúc học kỳ ${i + 1}`} type="date" {...form.register(`terms.${i}.endDate`)} />
              <Button variant="ghost" size="sm" aria-label={`Xóa học kỳ ${i + 1}`} onClick={() => terms.remove(i)} className="h-10 px-2">
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </div>
          ))}
          {terms.fields.length < 4 && (
            <Button variant="link" size="sm" onClick={() => terms.append({ name: `Học kỳ ${terms.fields.length + 1}`, startDate: '', endDate: '' })}>
              + Thêm học kỳ
            </Button>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm sm:col-span-3">
          <input type="checkbox" {...form.register('isCurrent')} className="size-4 accent-navy-900" />
          Đặt làm năm học hiện hành
        </label>
      </form>
    </Dialog>
  );
}

const schoolSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, '2–10 chữ in hoa hoặc số'),
  name: z.string().trim().min(3, 'Tên trường quá ngắn').max(200),
  address: z.string().trim().max(300),
});

function CreateSchoolDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateSchool();
  const form = useForm<z.input<typeof schoolSchema>, unknown, z.output<typeof schoolSchema>>({ resolver: zodResolver(schoolSchema), defaultValues: { code: '', name: '', address: '' } });
  const { errors } = form.formState;
  useEffect(() => {
    if (open) form.reset();
  }, [open, form]);
  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await create.mutateAsync({ ...v, address: v.address || undefined });
      toast.success('Đã tạo trường');
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không tạo được trường');
    }
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Thêm trường"
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form="create-school" loading={create.isPending}>
            Thêm trường
          </Button>
        </>
      }
    >
      <form id="create-school" onSubmit={onSubmit} noValidate className="grid gap-4">
        <Field label="Mã trường" error={errors.code?.message} hint="Dùng làm tiền tố mã học sinh, không đổi sau khi đã có học sinh." required>
          {(p) => <Input {...p} {...form.register('code')} className="uppercase" />}
        </Field>
        <Field label="Tên trường" error={errors.name?.message} required>
          {(p) => <Input {...p} {...form.register('name')} />}
        </Field>
        <Field label="Địa chỉ" error={errors.address?.message}>
          {(p) => <Input {...p} {...form.register('address')} />}
        </Field>
      </form>
    </Dialog>
  );
}

export function AcademicYearsPage() {
  const schools = useSchools();
  const [schoolId, setSchoolId] = useState('');
  const activeSchool = schoolId || schools.data?.[0]?.id || '';
  const years = useAcademicYears(activeSchool || undefined);
  const setCurrent = useSetCurrentYear();
  const [dialog, setDialog] = useState<'year' | 'school' | null>(null);
  const latest = years.data?.[0] ? Number(years.data[0].name.slice(0, 4)) + 1 : new Date().getFullYear();

  return (
    <div>
      <PageHeader
        eyebrow="Quản trị hệ thống"
        title="Năm học & trường"
        description="Năm học hiện hành quyết định lớp và học kỳ hiển thị trên dashboard."
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog('school')}>
              Thêm trường
            </Button>
            <Button onClick={() => setDialog('year')} disabled={!activeSchool}>
              <Plus aria-hidden className="size-4" /> Tạo năm học
            </Button>
          </>
        }
      />
      {schools.data && schools.data.length > 1 && (
        <Select aria-label="Trường" value={activeSchool} onChange={(e) => setSchoolId(e.target.value)} className="mt-6 w-80">
          {schools.data.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.code})
            </option>
          ))}
        </Select>
      )}
      <div className="mt-6">
        {(schools.isPending || years.isPending) && <ListSkeleton rows={4} />}
        {schools.isError && <ErrorState error={schools.error} onRetry={() => schools.refetch()} />}
        {schools.isSuccess && schools.data.length === 0 && (
          <EmptyState title="Chưa có trường nào" description="Thêm trường trước, sau đó tạo năm học." action={<Button size="sm" onClick={() => setDialog('school')}>Thêm trường</Button>} />
        )}
        {years.isSuccess && years.data.length === 0 && activeSchool && <EmptyState title="Chưa có năm học" action={<Button size="sm" onClick={() => setDialog('year')}>Tạo năm học</Button>} />}
        {years.data?.map((y) => (
          <section key={y.id} className="grid gap-x-8 border-b border-ivory-200 py-5 md:grid-cols-[180px_1fr_auto]">
            <div>
              <h2 className="font-serif text-[22px] font-semibold text-navy-900">{y.name}</h2>
              {y.isCurrent ? <Badge tone="positive">Hiện hành</Badge> : <span className="text-[13px] text-subtle">{y._count?.classes ?? 0} lớp</span>}
            </div>
            <div className="text-[13px]">
              <div className="tabular text-muted">
                {shortDate(y.startDate)} – {shortDate(y.endDate)}
                {y.isCurrent && ` · ${y._count?.classes ?? 0} lớp`}
              </div>
              <ul className="mt-2 space-y-0.5">
                {y.terms.map((t) => (
                  <li key={t.id} className="tabular">
                    <span className="inline-block w-24 text-ink">{t.name}</span>
                    <span className="text-subtle">
                      {shortDate(t.startDate)} – {shortDate(t.endDate)}
                    </span>
                  </li>
                ))}
                {y.terms.length === 0 && <li className="text-subtle">Chưa khai báo học kỳ</li>}
              </ul>
            </div>
            {!y.isCurrent && (
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 self-start md:mt-0"
                loading={setCurrent.isPending && setCurrent.variables === y.id}
                onClick={async () => {
                  try {
                    await setCurrent.mutateAsync(y.id);
                    toast.success(`Năm học ${y.name} là năm hiện hành`);
                  } catch (err) {
                    toast.error(err instanceof ApiError ? err.message : 'Không cập nhật được');
                  }
                }}
              >
                Đặt làm hiện hành
              </Button>
            )}
          </section>
        ))}
      </div>
      <CreateYearDialog open={dialog === 'year'} onClose={() => setDialog(null)} schoolId={activeSchool} nextStart={latest} />
      <CreateSchoolDialog open={dialog === 'school'} onClose={() => setDialog(null)} />
    </div>
  );
}

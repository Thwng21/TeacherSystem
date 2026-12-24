'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { ErrorState } from '@/components/ui/states';
import { useClasses, useTeachers } from '@/features/classes/api';
import { ApiError } from '@/lib/api-client';
import { useAnnounce } from './api';

type To = 'ALL_TEACHERS' | 'TEACHERS' | 'CLASSES';

export function OfficeNoticesPage() {
  const [to, setTo] = useState<To>('ALL_TEACHERS');
  const [ids, setIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [asking, setAsking] = useState(false);
  const teachers = useTeachers();
  const classes = useClasses();
  const send = useAnnounce();

  const source = to === 'CLASSES' ? classes : teachers;
  const options =
    to === 'CLASSES'
      ? (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent).map((c) => ({ id: c.id, name: `Lớp ${c.name}`, note: `${c.studentCount} học sinh` }))
      : (teachers.data ?? []).map((t) => ({ id: t.id, name: t.displayName ?? t.fullName ?? t.email ?? '', note: '' }));
  const all = options.length > 0 && options.every((o) => ids.includes(o.id));
  const ready = title.trim().length >= 3 && !!body.trim() && (to === 'ALL_TEACHERS' ? !!teachers.data?.length : ids.length > 0);
  const who = to === 'ALL_TEACHERS' ? `tất cả ${teachers.data?.length ?? 0} giáo viên` : to === 'TEACHERS' ? `${ids.length} giáo viên đã chọn` : `học sinh của ${ids.length} lớp đã chọn`;

  const submit = async () => {
    try {
      const r = await send.mutateAsync({ title: title.trim(), body: body.trim(), to: to === 'CLASSES' ? 'CLASSES' : 'TEACHERS', ids: to === 'ALL_TEACHERS' ? [] : ids });
      toast.success(`Đã gửi cho ${r.sent} người`);
      setTitle('');
      setBody('');
      setIds([]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không gửi được thông báo');
    }
    setAsking(false);
  };

  return (
    <div>
      <PageHeader eyebrow="Giáo vụ" title="Gửi thông báo" description="Hiện trong chuông thông báo của người nhận, và trên điện thoại nếu người đó đã bật." />
      <form
        className="mt-6 grid max-w-3xl gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) setAsking(true);
        }}
      >
        <Field label="Gửi cho" required>
          {(p) => (
            <Select {...p} value={to} onChange={(e) => (setTo(e.target.value as To), setIds([]))}>
              <option value="ALL_TEACHERS">Tất cả giáo viên</option>
              <option value="TEACHERS">Một số giáo viên</option>
              <option value="CLASSES">Học sinh theo lớp</option>
            </Select>
          )}
        </Field>
        {source.isError && <ErrorState error={source.error} onRetry={() => source.refetch()} />}
        {to !== 'ALL_TEACHERS' && options.length > 0 && (
          <fieldset className="rounded-md border border-ivory-300 bg-white p-4">
            <legend className="px-1 text-[13px] font-medium">{to === 'CLASSES' ? 'Chọn lớp' : 'Chọn giáo viên'}</legend>
            <label className="mb-2 flex items-center gap-2 border-b border-ivory-200 pb-2 text-sm font-medium">
              <input type="checkbox" checked={all} onChange={() => setIds(all ? [] : options.map((o) => o.id))} className="size-4 accent-navy-900" /> Chọn tất cả
            </label>
            <div className="grid max-h-72 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-2">
              {options.map((o) => (
                <label key={o.id} className="flex min-h-8 items-center gap-2 text-sm">
                  <input type="checkbox" checked={ids.includes(o.id)} onChange={() => setIds(ids.includes(o.id) ? ids.filter((x) => x !== o.id) : [...ids, o.id])} className="size-4 accent-navy-900" />
                  {o.name} {o.note && <span className="text-[13px] text-subtle">{o.note}</span>}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <Field label="Tiêu đề" required>
          {(p) => <Input {...p} value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Họp hội đồng chiều thứ Sáu" />}
        </Field>
        <Field label="Nội dung" required>
          {(p) => <Textarea {...p} rows={6} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />}
        </Field>
        <Button type="submit" disabled={!ready} className="justify-self-start">
          <Send aria-hidden className="size-4" /> Gửi thông báo
        </Button>
      </form>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={submit} loading={send.isPending} title="Gửi thông báo?" description={`“${title.trim()}” sẽ gửi tới ${who}. Gửi rồi không thu hồi được.`} confirmLabel="Gửi" />
    </div>
  );
}

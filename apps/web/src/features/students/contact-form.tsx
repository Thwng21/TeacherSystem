'use client';

import { useEffect, useState } from 'react';
import { MessageCircle, Phone, Plus, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import type { Guardian, StudentDetail } from '@/types/api';
import { useUpdateStudent } from './api';

const RELATIONS = ['Bố', 'Mẹ', 'Ông', 'Bà', 'Anh/Chị', 'Cô/Chú/Bác', 'Người giám hộ'];
const MAX = 4;
const phoneOk = (v: string) => !v.trim() || /^(\+?84|0)?\d{9,10}$/.test(v.replace(/[\s.()-]/g, ''));

/** Gọi hoặc mở Zalo theo số đã lưu */
function CallButtons({ phone, who }: { phone: string; who: string }) {
  if (!phone) return null;
  return (
    <span className="flex gap-1.5">
      <a href={`tel:${phone}`} aria-label={`Gọi ${who}`} className={buttonClass('secondary', 'sm')}>
        <Phone aria-hidden className="size-4" /> Gọi
      </a>
      <a href={`https://zalo.me/${phone}`} target="_blank" rel="noopener noreferrer" aria-label={`Nhắn Zalo cho ${who}`} className={buttonClass('secondary', 'sm')}>
        <MessageCircle aria-hidden className="size-4" /> Zalo
      </a>
    </span>
  );
}

/** Phụ huynh và cách liên hệ của một học sinh. */
export function ContactForm({ s }: { s: StudentDetail }) {
  const update = useUpdateStudent(s.id);
  const saved = s.contact;
  const start = () => ({
    phone: saved.phone ?? '',
    address: saved.address ?? '',
    note: saved.note ?? '',
    guardians: saved.guardians.length ? saved.guardians : [{ relation: 'Bố', name: '', phone: '' }],
  });
  const [v, setV] = useState(start);
  const [dirty, setDirty] = useState(false);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    // Trang tự tải lại dữ liệu khi quay lại tab: không ghi đè phần đang gõ dở
    if (!dirty) setV(start());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const set = (p: Partial<typeof v>) => {
    setV((x) => ({ ...x, ...p }));
    setDirty(true);
  };
  const setG = (i: number, p: Partial<Guardian>) => set({ guardians: v.guardians.map((g, k) => (k === i ? { ...g, ...p } : g)) });
  const badPhone = (p: string) => (tried && !phoneOk(p) ? 'Số điện thoại gồm 10 số, ví dụ 0912345678' : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (![v.phone, ...v.guardians.map((g) => g.phone)].every(phoneOk)) return;
    try {
      const d = await update.mutateAsync({ contact: { ...v, guardians: v.guardians.filter((g) => g.name.trim() || g.phone.trim()) } });
      setV({ phone: d.contact.phone ?? '', address: d.contact.address ?? '', note: d.contact.note ?? '', guardians: d.contact.guardians.length ? d.contact.guardians : [{ relation: 'Bố', name: '', phone: '' }] });
      setDirty(false);
      setTried(false);
      toast.success('Đã lưu thông tin liên hệ');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không lưu được');
    }
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-xl space-y-4">
      <ul className="space-y-3">
        {v.guardians.map((g, i) => (
          <li key={i} className="rounded-sm border border-ivory-300 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <UserRound aria-hidden className="size-4 text-navy-700" />
              <h3 className="mr-auto text-[14px] font-semibold text-navy-900">Phụ huynh {v.guardians.length > 1 ? i + 1 : ''}</h3>
              {!dirty && <CallButtons phone={g.phone} who={g.name || 'phụ huynh'} />}
              {(v.guardians.length > 1 || g.name || g.phone) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="!px-2"
                  aria-label={`Bỏ phụ huynh ${i + 1}`}
                  onClick={() => set({ guardians: v.guardians.length > 1 ? v.guardians.filter((_, k) => k !== i) : [{ relation: 'Bố', name: '', phone: '' }] })}
                >
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Họ và tên" className="sm:col-span-2">
                {(p) => <Input {...p} value={g.name} maxLength={120} autoComplete="off" onChange={(e) => setG(i, { name: e.target.value })} />}
              </Field>
              <Field label="Quan hệ với học sinh">
                {(p) => (
                  <Select {...p} value={g.relation} onChange={(e) => setG(i, { relation: e.target.value })}>
                    <option value="">Không ghi</option>
                    {[...new Set([...RELATIONS, g.relation])].filter(Boolean).map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Số điện thoại" error={badPhone(g.phone)}>
                {(p) => <Input {...p} type="tel" inputMode="tel" value={g.phone} maxLength={20} autoComplete="off" onChange={(e) => setG(i, { phone: e.target.value })} />}
              </Field>
            </div>
          </li>
        ))}
      </ul>
      {v.guardians.length < MAX && (
        <Button variant="secondary" size="sm" onClick={() => set({ guardians: [...v.guardians, { relation: v.guardians.some((g) => g.relation === 'Mẹ') ? '' : 'Mẹ', name: '', phone: '' }] })}>
          <Plus aria-hidden className="size-4" /> Thêm phụ huynh
        </Button>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Số điện thoại học sinh" error={badPhone(v.phone)}>
          {(p) => <Input {...p} type="tel" inputMode="tel" value={v.phone} maxLength={20} autoComplete="off" onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
        <Field label="Địa chỉ">{(p) => <Input {...p} value={v.address} maxLength={255} autoComplete="off" onChange={(e) => set({ address: e.target.value })} />}</Field>
        <Field label="Ghi chú liên hệ" className="sm:col-span-2">
          {(p) => <Textarea {...p} value={v.note} maxLength={500} placeholder="Ví dụ: gọi mẹ sau 17 giờ, em đang ở với bà" onChange={(e) => set({ note: e.target.value })} />}
        </Field>
      </div>
      <Button type="submit" loading={update.isPending} disabled={!dirty}>
        Lưu liên hệ
      </Button>
      <p className="text-[12.5px] text-muted">Chỉ giáo viên của lớp, giáo vụ và quản trị viên xem được phần này. Học sinh không thấy.</p>
    </form>
  );
}

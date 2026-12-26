'use client';

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Clock, Laptop, LogOut, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { bellSessions, NAV_ALWAYS, START_PAGES, type NoticeKind, type QuietHours, type UserSettings } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { TEACHER_NAV } from '@/components/layout/nav-config';
import { errMsg } from '@/features/assignments/shared-ui';
import { useBellSchedule } from '@/features/schedule/api';
import { BellScheduleDialog } from '@/features/schedule/bell-dialog';
import { cn } from '@/lib/cn';
import { deviceName } from '@/lib/device';
import { relativeTime } from '@/lib/format';
import { useLoginSessions, useRevokeSessions, useSaveSettings, useSettings, type MySettings } from './api';
import { ReasonEditor } from './reason-editor';

/** Khung của một nhóm cài đặt. */
export function Box({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-sm border border-ivory-200 bg-white p-4 sm:p-6">
      <h2 id={id} className="text-[16px] font-semibold text-navy-900">
        {title}
      </h2>
      {description && <p className="mt-1 max-w-2xl text-[13.5px] text-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Công tắc bật, tắt kèm lời giải thích. */
function Switch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p id={id} className="font-medium">
          {label}
        </p>
        {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60', checked ? 'bg-navy-700' : 'bg-ivory-300')}
      >
        <span aria-hidden className={cn('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

function useSaver() {
  const save = useSaveSettings();
  const run = async (body: Partial<UserSettings> & { phone?: string }, done = 'Đã lưu') => {
    try {
      await save.mutateAsync(body);
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được'));
      return false;
    }
  };
  return { run, pending: save.isPending };
}

/** Chờ tải xong cài đặt rồi mới dựng các ô nhập. */
function Loaded({ children }: { children: (d: MySettings) => ReactNode }) {
  const q = useSettings();
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={4} />;
  return <>{children(q.data)}</>;
}

// ───────────────────────── Hồ sơ: liên hệ với phụ huynh ─────────────────────────

function PhoneForm({ d }: { d: MySettings }) {
  const { run, pending } = useSaver();
  const [phone, setPhone] = useState(d.phone);
  const [show, setShow] = useState(d.settings.phoneToParents);
  const bad = !!phone.trim() && !/^[0-9 +().-]{8,20}$/.test(phone.trim());
  const dirty = phone.trim() !== d.phone || show !== d.settings.phoneToParents;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run({ phone: phone.trim(), phoneToParents: show });
  };
  return (
    <form onSubmit={submit} className="max-w-xl">
      <Field label="Số điện thoại" error={bad ? 'Số điện thoại chưa đúng' : undefined} className="sm:max-w-64">
        {(p) => <Input {...p} type="tel" autoComplete="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <div className="mt-2">
        <Switch label="Hiện số này cho phụ huynh" hint="Ai có đường dẫn phụ huynh đều thấy, bấm vào là gọi hoặc nhắn Zalo được." checked={show} onChange={setShow} />
      </div>
      <Button type="submit" className="mt-2" loading={pending} disabled={!dirty || bad}>
        Lưu
      </Button>
    </form>
  );
}

export const ParentContact = () => (
  <Box title="Liên hệ với phụ huynh">
    <Loaded>{(d) => <PhoneForm d={d} />}</Loaded>
  </Box>
);

// ───────────────────────── Dạy học ─────────────────────────

function BellSummary() {
  const bell = useBellSchedule();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-200">
        {bellSessions(bell).map((s) => (
          <li key={s.index} className="flex flex-wrap justify-between gap-x-4 px-3 py-2.5">
            <span className="font-medium">{s.label}</span>
            <span className="tabular text-muted">
              {s.periods.length} {bell.unit.toLowerCase()}, {bell.times[s.periods[0] - 1]?.start} đến {bell.times[s.periods[s.periods.length - 1] - 1]?.end}
            </span>
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>
        <Clock aria-hidden className="size-4" /> Sửa khung giờ
      </Button>
      <BellScheduleDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function TeachingPanel() {
  const { run, pending } = useSaver();
  return (
    <Loaded>
      {({ settings: s }) => (
        <>
          <Box title="Khi vào hệ thống và vào tiết">
            <Field label="Trang mở ra sau khi đăng nhập" className="max-w-64">
              {(p) => (
                <Select {...p} value={s.startPage} disabled={pending} onChange={(e) => void run({ startPage: e.target.value })}>
                  {START_PAGES.map((x) => (
                    <option key={x.href} value={x.href}>
                      {x.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div className="mt-3 max-w-2xl">
              <Switch
                label="Học sinh có nút “Cần giúp” trong giờ học"
                hint="Áp dụng cho mọi tiết. Trong màn hình Vào tiết thầy cô vẫn bật, tắt riêng từng tiết được."
                checked={s.helpOpen}
                disabled={pending}
                onChange={(v) => void run({ helpOpen: v })}
              />
            </div>
          </Box>
          <Box title="Khung giờ tiết học" description="Giờ từng tiết khi xếp thời khóa biểu. Tiết đã xếp giữ nguyên giờ cũ.">
            <BellSummary />
          </Box>
          <Box title="Lý do cộng, trừ điểm" description="Các nút bấm nhanh ở trang Nề nếp, sơ đồ lớp và màn hình Vào tiết. Đặt lý do hay dùng lên đầu.">
            <ReasonEditor saved={s.reasons} />
          </Box>
        </>
      )}
    </Loaded>
  );
}

// ───────────────────────── Thông báo ─────────────────────────

const KINDS: { kind: NoticeKind; label: string; hint: string }[] = [
  { kind: 'LESSONS', label: 'Lịch dạy hôm nay', hint: 'Mỗi ngày một lần, liệt kê các tiết trong ngày' },
  { kind: 'GRADING', label: 'Bài chờ chấm', hint: 'Mỗi ngày một lần khi còn bài chưa chấm' },
  { kind: 'QUESTIONS', label: 'Học sinh hỏi bài', hint: 'Báo ngay khi có câu hỏi mới' },
  { kind: 'SHARES', label: 'Đồng nghiệp chia sẻ', hint: 'Khi có người gửi đề, giáo án, trò chơi cho thầy cô' },
];

function QuietForm({ saved }: { saved: QuietHours }) {
  const { run, pending } = useSaver();
  const [q, setQ] = useState(saved);
  useEffect(() => setQ(saved), [saved]);
  const changed = q.from !== saved.from || q.to !== saved.to;
  return (
    <div className="max-w-2xl">
      <Switch label="Bật giờ yên lặng" checked={saved.on} disabled={pending} onChange={(on) => void run({ quiet: { ...q, on } })} />
      {saved.on && (
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <Field label="Từ">{(p) => <Input {...p} type="time" className="!w-32" value={q.from} onChange={(e) => setQ({ ...q, from: e.target.value })} />}</Field>
          <Field label="Đến">{(p) => <Input {...p} type="time" className="!w-32" value={q.to} onChange={(e) => setQ({ ...q, to: e.target.value })} />}</Field>
          <Button variant="secondary" loading={pending} disabled={!changed || !q.from || !q.to || q.from === q.to} onClick={() => void run({ quiet: q })}>
            Lưu giờ
          </Button>
        </div>
      )}
    </div>
  );
}

export function NoticePanel({ area }: { area: 'teacher' | 'student' }) {
  const { run, pending } = useSaver();
  return (
    <Loaded>
      {({ settings: s }) => (
        <>
          {area === 'teacher' && (
            <Box title="Nhận thông báo nào" description="Loại đã tắt sẽ không hiện ở chuông và không gửi tới điện thoại.">
              <div className="-my-3 max-w-2xl divide-y divide-ivory-200">
                {KINDS.map((k) => (
                  <Switch
                    key={k.kind}
                    label={k.label}
                    hint={k.hint}
                    checked={!s.muted.includes(k.kind)}
                    disabled={pending}
                    onChange={(on) => void run({ muted: on ? s.muted.filter((m) => m !== k.kind) : [...s.muted, k.kind] })}
                  />
                ))}
              </div>
            </Box>
          )}
          <Box title="Giờ yên lặng" description={`Trong khoảng này điện thoại và máy tính không báo. ${area === 'student' ? 'Em' : 'Thầy cô'} vẫn xem lại được ở chuông thông báo.`}>
            <QuietForm saved={s.quiet} />
          </Box>
        </>
      )}
    </Loaded>
  );
}

// ───────────────────────── Menu ─────────────────────────

export function MenuPanel() {
  const { run, pending } = useSaver();
  return (
    <Box title="Mục hiện trên menu" description="Bỏ chọn những mục ít dùng cho menu gọn lại. Dữ liệu vẫn còn nguyên, chọn lại là hiện.">
      <Loaded>
        {({ settings: s }) => (
          <>
            <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
              {TEACHER_NAV.filter((g) => g.label).map((g) => (
                <fieldset key={g.label}>
                  <legend className="mb-1.5 text-[13px] font-semibold text-muted">{g.label}</legend>
                  {g.items
                    .filter((i) => !NAV_ALWAYS.includes(i.href))
                    .map((i) => {
                      const on = !s.hiddenNav.includes(i.href);
                      return (
                        <label key={i.href} className="flex min-h-9 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            className="size-4 accent-navy-700"
                            checked={on}
                            disabled={pending}
                            onChange={() => void run({ hiddenNav: on ? [...s.hiddenNav, i.href] : s.hiddenNav.filter((h) => h !== i.href) }, on ? `Đã ẩn ${i.label}` : `Đã hiện ${i.label}`)}
                          />
                          <i.icon aria-hidden className="size-4 text-subtle" />
                          <span className={cn(!on && 'text-subtle')}>{i.label}</span>
                        </label>
                      );
                    })}
                </fieldset>
              ))}
            </div>
            {s.hiddenNav.length > 0 && (
              <Button variant="secondary" className="mt-5" loading={pending} onClick={() => void run({ hiddenNav: [] }, 'Đã hiện lại tất cả')}>
                Hiện lại tất cả
              </Button>
            )}
          </>
        )}
      </Loaded>
    </Box>
  );
}

// ───────────────────────── Thiết bị đang đăng nhập ─────────────────────────

export function SessionsList() {
  const q = useLoginSessions();
  const { one, others } = useRevokeSessions();
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={2} />;
  const rest = q.data.filter((s) => !s.current).length;
  const fail = (e: unknown) => toast.error(errMsg(e, 'Không đăng xuất được'));
  return (
    <>
      <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-200">
        {q.data.map((s) => {
          const name = deviceName(s.userAgent ?? '');
          const Icon = /iPhone|iPad|Android/.test(name) ? Smartphone : Laptop;
          return (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <Icon aria-hidden className="size-5 shrink-0 text-subtle" />
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">
                  {name} {s.current && <Badge tone="positive">Máy này</Badge>}
                </p>
                <p className="text-[13px] text-muted">{s.current ? 'Đang dùng' : `Dùng gần nhất ${relativeTime(s.lastUsedAt)}`}</p>
              </div>
              {!s.current && (
                <Button variant="ghost" size="sm" aria-label={`Đăng xuất ${name}`} disabled={one.isPending} onClick={() => one.mutate(s.id, { onSuccess: () => toast.success(`Đã đăng xuất ${name}`), onError: fail })}>
                  <LogOut aria-hidden className="size-4" /> <span className="hidden sm:inline">Đăng xuất</span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {rest > 0 && (
        <Button variant="secondary" className="mt-4" loading={others.isPending} onClick={() => others.mutate(undefined, { onSuccess: (r) => toast.success(`Đã đăng xuất ${r.count} máy khác`), onError: fail })}>
          Đăng xuất {rest} máy khác
        </Button>
      )}
    </>
  );
}

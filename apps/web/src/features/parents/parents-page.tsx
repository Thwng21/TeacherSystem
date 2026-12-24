'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft, Copy, ExternalLink, Link2, PencilLine, Printer, School, Search, ShieldOff, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { QrCode } from '@/components/ui/qr';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { useSession } from '@/features/auth/session-store';
import { ClassGate, ClassSelect, useClassParam } from '@/features/class-tools/class-picker';
import { cn } from '@/lib/cn';
import { relativeTime, shortDate } from '@/lib/format';
import { parentUrl, useCreateLinks, useParentLinks, useRevokeAll, useRevokeLink, useSetSchool, useUpdateLink, type NewLinks, type ParentStudent } from './api';

const TERMS = [
  { days: 30, label: '1 tháng' },
  { days: 90, label: '3 tháng' },
  { days: 150, label: '1 học kỳ (5 tháng)' },
  { days: 300, label: 'Cả năm học (10 tháng)' },
];
const DEFAULT_MESSAGE = 'Kính gửi phụ huynh, đây là trang theo dõi tình hình học tập của con. Phụ huynh mở lại đường dẫn này bất cứ lúc nào để xem thông tin mới nhất.';

type Filter = 'all' | 'none' | 'unseen' | 'seen';
const active = (s: ParentStudent) => (s.link && !s.link.expired ? s.link : null);

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error('Trình duyệt không cho sao chép. Thầy cô bôi đen rồi sao chép bằng tay.');
  }
}

export function ParentsPage() {
  const state = useClassParam();
  const { klass, classes, pick } = state;
  return (
    <div>
      <PageHeader
        eyebrow="Liên lạc"
        title="Kênh phụ huynh"
        description="Mỗi em có một đường dẫn riêng để phụ huynh xem điểm danh, điểm số, bài còn thiếu và nề nếp. Phụ huynh không cần tài khoản."
        actions={klass && <ClassSelect classes={classes} value={klass.id} onChange={pick} />}
      />
      <ClassGate state={state} />
      {klass && <ClassLinks key={klass.id} classId={klass.id} className={klass.name} />}
    </div>
  );
}

function ClassLinks({ classId, className }: { classId: string; className: string }) {
  const q = useParentLinks(classId);
  const revoke = useRevokeLink();
  const revokeAll = useRevokeAll(classId);
  const [filter, setFilter] = useState<Filter>('all');
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [naming, setNaming] = useState(false);
  const [made, setMade] = useState<NewLinks | null>(null);
  const [editing, setEditing] = useState<ParentStudent | null>(null);
  const [stop, setStop] = useState<ParentStudent | 'all' | null>(null);

  const students = useMemo(() => q.data?.students ?? [], [q.data]);
  if (q.isError) return <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={8} />;
  if (!students.length) return <EmptyState className="mt-8" icon={<Users aria-hidden />} title={`Lớp ${className} chưa có học sinh`} description="Thêm học sinh vào lớp trước khi tạo đường dẫn cho phụ huynh." />;
  if (made) return <NewLinksPanel made={made} className={className} school={q.data.school ?? ''} onBack={() => setMade(null)} />;

  const count = {
    all: students.length,
    none: students.filter((s) => !active(s)).length,
    unseen: students.filter((s) => active(s)?.viewCount === 0).length,
    seen: students.filter((s) => (active(s)?.viewCount ?? 0) > 0).length,
  };
  const word = find.trim().toLowerCase();
  const shown = students.filter((s) => {
    if (word && !s.fullName.toLowerCase().includes(word) && !s.studentCode.toLowerCase().includes(word)) return false;
    const l = active(s);
    return filter === 'all' || (filter === 'none' ? !l : filter === 'unseen' ? l?.viewCount === 0 : (l?.viewCount ?? 0) > 0);
  });
  const allShown = shown.length > 0 && shown.every((s) => picked.includes(s.studentId));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const school = q.data.school ?? '';
  return (
    <div className="mt-6">
      <div className={cn('mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sm border px-4 py-3', school ? 'border-ivory-300 bg-white' : 'border-sun-500 bg-sun-100')}>
        <School aria-hidden className="size-5 shrink-0 text-navy-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">Tên trường phụ huynh lớp {className} nhìn thấy</p>
          <p className="break-words font-medium text-ink">{school || 'Chưa đặt tên trường'}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setNaming(true)}>
          <PencilLine aria-hidden className="size-4" /> {school ? 'Sửa tên trường' : 'Đặt tên trường'}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['all', 'Cả lớp'],
            ['none', 'Chưa có đường dẫn'],
            ['unseen', 'Phụ huynh chưa mở'],
            ['seen', 'Phụ huynh đã xem'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={cn('h-9 rounded-full border px-4 text-[13.5px] font-medium', filter === k ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300')}
          >
            {label} <span className="tabular opacity-75">{count[k]}</span>
          </button>
        ))}
        <div className="relative w-full sm:ml-auto sm:w-56">
          <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Tìm học sinh" placeholder="Tìm học sinh" value={find} onChange={(e) => setFind(e.target.value)} className="pl-9" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-sm border border-ivory-300 bg-white px-4 py-3">
        <label className="flex items-center gap-2 text-[14px]">
          <input
            type="checkbox"
            className="size-4 accent-navy-700"
            checked={allShown}
            onChange={() => setPicked((p) => (allShown ? p.filter((id) => !shown.some((s) => s.studentId === id)) : [...new Set([...p, ...shown.map((s) => s.studentId)])]))}
          />
          Chọn tất cả
        </label>
        {picked.length > 0 && <span className="text-[13.5px] text-muted">Đã chọn {picked.length} em</span>}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {count.all > count.none && (
            <Button variant="ghost" size="sm" onClick={() => setStop('all')}>
              <ShieldOff aria-hidden className="size-4" /> Thu hồi cả lớp
            </Button>
          )}
          {count.none > 0 && picked.length === 0 && (
            <Button size="sm" variant="secondary" onClick={() => setPicked(students.filter((s) => !active(s)).map((s) => s.studentId))}>
              Chọn {count.none} em chưa có
            </Button>
          )}
          <Button size="sm" disabled={!picked.length} onClick={() => setCreating(true)}>
            <Link2 aria-hidden className="size-4" /> Tạo đường dẫn
          </Button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-muted">Không có em nào khớp.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ivory-200 overflow-hidden rounded-sm border border-ivory-300 bg-white">
          {shown.map((s) => {
            const l = active(s);
            return (
              <li key={s.studentId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_200px_150px_84px]">
                <label className="col-span-2 flex min-w-0 cursor-pointer md:col-span-1 items-center gap-3">
                  <input type="checkbox" className="size-4 shrink-0 accent-navy-700" checked={picked.includes(s.studentId)} onChange={() => toggle(s.studentId)} />
                  <span className="tabular w-6 shrink-0 text-right text-[13px] text-subtle">{s.studentNumber ?? ''}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{s.fullName}</span>
                    <span className="font-mono text-[12px] text-subtle">{s.studentCode}</span>
                  </span>
                </label>
                <div className="min-w-0 pl-[52px] text-[13px] md:pl-0">
                  {l ? (
                    <>
                      <span>{l.viewCount ? <Badge tone="positive">Đã xem {l.viewCount} lần</Badge> : <Badge tone="warning">Chưa mở</Badge>}</span>
                      <span className="mt-1 block text-muted">{l.lastViewedAt ? `Lần gần nhất: ${relativeTime(l.lastViewedAt)}` : `Tạo ngày ${shortDate(l.createdAt)}`}</span>
                    </>
                  ) : (
                    <span>
                      <Badge>{s.link?.expired ? 'Đã hết hạn' : 'Chưa có đường dẫn'}</Badge>
                    </span>
                  )}
                </div>
                <div className="hidden text-[13px] text-muted md:block">{l && `Đến ${shortDate(l.expiresAt)}`}</div>
                <div className="flex justify-end gap-1">
                  {l && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => setEditing(s)} aria-label={`Sửa đường dẫn của ${s.fullName}`} title="Sửa lời nhắn, gia hạn">
                        <PencilLine aria-hidden className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setStop(s)} aria-label={`Thu hồi đường dẫn của ${s.fullName}`} title="Thu hồi">
                        <ShieldOff aria-hidden className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {naming && <SchoolDialog classId={classId} className={className} school={school} onClose={() => setNaming(false)} />}
      {creating && (
        <CreateDialog
          classId={classId}
          school={school}
          students={students.filter((s) => picked.includes(s.studentId))}
          onClose={() => setCreating(false)}
          onMade={(r) => {
            setCreating(false);
            setPicked([]);
            setMade(r);
            window.scrollTo({ top: 0 });
          }}
        />
      )}
      {editing?.link && <EditDialog key={editing.link.id} student={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!stop}
        onClose={() => setStop(null)}
        tone="danger"
        title={stop === 'all' ? `Thu hồi đường dẫn của cả lớp ${className}?` : `Thu hồi đường dẫn của ${stop?.fullName ?? ''}?`}
        description="Phụ huynh đang giữ đường dẫn cũ sẽ không mở được nữa. Muốn cho xem lại, thầy cô tạo đường dẫn mới và gửi lại."
        confirmLabel="Thu hồi"
        loading={revoke.isPending || revokeAll.isPending}
        onConfirm={async () => {
          try {
            if (stop === 'all') await revokeAll.mutateAsync();
            else if (stop?.link) await revoke.mutateAsync(stop.link.id);
            toast.success('Đã thu hồi');
            setStop(null);
          } catch (e) {
            toast.error(errMsg(e, 'Không thu hồi được'));
          }
        }}
      />
    </div>
  );
}

/** Đổi tên trường: cho riêng lớp này hoặc cho mọi lớp của giáo viên. */
function SchoolDialog({ classId, className, school, onClose }: { classId: string; className: string; school: string; onClose: () => void }) {
  const save = useSetSchool(classId);
  const [name, setName] = useState(school);
  const [all, setAll] = useState(!school);
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!save.isPending}
      title="Tên trường"
      description="Đường dẫn đã gửi cho phụ huynh cũng đổi theo, không cần gửi lại."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Hủy
          </Button>
          <Button
            loading={save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({ name: name.trim(), all });
                if (all) {
                  const { user, setUser } = useSession.getState();
                  if (user) setUser({ ...user, schoolName: name.trim() });
                }
                toast.success('Đã lưu tên trường');
                onClose();
              } catch (e) {
                toast.error(errMsg(e, 'Không lưu được tên trường'));
              }
            }}
          >
            Lưu
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Tên trường hoặc trung tâm">{(p) => <Input {...p} maxLength={200} placeholder="Trường THCS Nguyễn Du" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <fieldset className="space-y-2 text-[14px]">
          <legend className="mb-2 font-medium text-ink">Dùng cho</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="scope" className="mt-1 size-4 accent-navy-700" checked={!all} onChange={() => setAll(false)} />
            <span>Chỉ lớp {className}</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="scope" className="mt-1 size-4 accent-navy-700" checked={all} onChange={() => setAll(true)} />
            <span>
              Tất cả lớp của tôi
              <span className="block text-[13px] text-muted">Thay cả tên đã đặt riêng cho từng lớp.</span>
            </span>
          </label>
        </fieldset>
      </div>
    </Dialog>
  );
}

function CreateDialog({ classId, school, students, onClose, onMade }: { classId: string; school: string; students: ParentStudent[]; onClose: () => void; onMade: (r: NewLinks) => void }) {
  const create = useCreateLinks(classId);
  const [days, setDays] = useState(150);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const setSchool = useSetSchool(classId);
  const [name, setName] = useState(school);
  const busy = create.isPending || setSchool.isPending;
  const replaced = students.filter((s) => active(s));
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={`Tạo đường dẫn cho ${students.length} em`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              try {
                if (name.trim() !== school) await setSchool.mutateAsync({ name: name.trim(), all: false });
                onMade(await create.mutateAsync({ studentIds: students.map((s) => s.studentId), days, message: message.trim() || undefined }));
              } catch (e) {
                toast.error(errMsg(e, 'Không tạo được đường dẫn'));
              }
            }}
          >
            Tạo đường dẫn
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {replaced.length > 0 && (
          <p className="rounded-xs bg-warning-soft px-3 py-2 text-[13.5px] text-warning">
            {replaced.length === 1 ? `${replaced[0].fullName} đang có` : `${replaced.length} em đang có`} đường dẫn còn dùng được. Tạo mới sẽ làm đường dẫn cũ ngừng hoạt động.
          </p>
        )}
        <Field label="Tên trường" hint="Hiện ở đầu trang phụ huynh và trên phiếu in. Sửa ở đây chỉ áp dụng cho lớp này.">
          {(p) => <Input {...p} maxLength={200} placeholder="Trường THCS Nguyễn Du" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Thời gian sử dụng">
          {(p) => (
            <Select {...p} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {TERMS.map((t) => (
                <option key={t.days} value={t.days}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Lời nhắn đầu trang" hint="Phụ huynh đọc được khi mở đường dẫn. Để trống nếu không cần.">
          {(p) => <Textarea {...p} rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />}
        </Field>
        <div className="rounded-xs bg-ivory-100 px-3 py-2 text-[13px] text-muted">
          <p className="font-medium text-ink">Phụ huynh xem được gì?</p>
          <p className="mt-1">Chỉ thông tin của con mình trong các lớp thầy cô dạy: điểm danh, điểm đã trả, bài chưa làm, nề nếp, lịch học 7 ngày tới và thông báo gửi lớp. Đường dẫn không hiện tên, số điện thoại hay địa chỉ gia đình.</p>
        </div>
      </div>
    </Dialog>
  );
}

function EditDialog({ student, onClose }: { student: ParentStudent; onClose: () => void }) {
  const link = student.link!;
  const save = useUpdateLink();
  const [message, setMessage] = useState(link.message ?? '');
  const [days, setDays] = useState(0);
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!save.isPending}
      title={`Đường dẫn của ${student.fullName}`}
      description={`Dùng đến ${shortDate(link.expiresAt)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Hủy
          </Button>
          <Button
            loading={save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({ id: link.id, message: message.trim() || null, ...(days ? { days } : {}) });
                toast.success('Đã lưu');
                onClose();
              } catch (e) {
                toast.error(errMsg(e, 'Không lưu được'));
              }
            }}
          >
            Lưu
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Gia hạn">
          {(p) => (
            <Select {...p} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={0}>Giữ nguyên</option>
              {TERMS.map((t) => (
                <option key={t.days} value={t.days}>
                  {t.label} kể từ hôm nay
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Lời nhắn riêng cho phụ huynh" hint="Phụ huynh thấy ngay ở lần mở tiếp theo.">
          {(p) => <Textarea {...p} rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />}
        </Field>
        <p className="text-[13px] text-muted">Vì lý do an toàn, hệ thống không giữ lại đường dẫn sau khi tạo. Nếu phụ huynh làm mất, thầy cô tạo đường dẫn mới.</p>
      </div>
    </Dialog>
  );
}

/** Đường dẫn vừa tạo: chỉ hiện một lần vì máy chủ chỉ giữ mã băm. */
function NewLinksPanel({ made, className, school, onBack }: { made: NewLinks; className: string; school: string; onBack: () => void }) {
  const [leave, setLeave] = useState(false);
  const [kept, setKept] = useState(false);
  const all = made.links.map((l) => `${l.fullName}: ${parentUrl(l.token)}`).join('\n');
  return (
    <div className="mt-6">
      <div className="rounded-sm border border-sun-500 bg-sun-100 px-4 py-3">
        <p className="font-semibold text-navy-900">Đã tạo {made.links.length} đường dẫn. Hãy in hoặc sao chép ngay.</p>
        <p className="mt-1 text-[13.5px] text-navy-800">Rời trang này là không xem lại được các đường dẫn. Mỗi phiếu chỉ đưa cho đúng phụ huynh của em đó.</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => (kept ? onBack() : setLeave(true))}>
          <ArrowLeft aria-hidden className="size-4" /> Xong
        </Button>
        <Button
          variant="secondary"
          className="sm:ml-auto"
          onClick={() => {
            setKept(true);
            void copyText(all, 'Đã sao chép danh sách đường dẫn');
          }}
        >
          <Copy aria-hidden className="size-4" /> Sao chép tất cả
        </Button>
        <Button
          onClick={() => {
            setKept(true);
            window.print();
          }}
        >
          <Printer aria-hidden className="size-4" /> In phiếu
        </Button>
      </div>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {made.links.map((l) => {
          const url = parentUrl(l.token);
          return (
            <li key={l.studentId} className="flex gap-4 rounded-sm border border-ivory-300 bg-white p-4">
              <QrCode value={url} label={`Mã QR của ${l.fullName}`} className="size-28 shrink-0 sm:size-32" />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-serif text-[17px] font-semibold text-navy-900">{l.fullName}</p>
                <p className="font-mono text-[12px] text-subtle">{l.studentCode}</p>
                <p className="mt-2 break-all text-[12px] leading-[17px] text-muted">{url}</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setKept(true);
                      void copyText(url, `Đã sao chép đường dẫn của ${l.fullName}`);
                    }}
                  >
                    <Copy aria-hidden className="size-4" /> Sao chép
                  </Button>
                  <a href={url} target="_blank" rel="noreferrer" className={buttonClass('ghost', 'sm')}>
                    <ExternalLink aria-hidden className="size-4" /> Mở thử
                  </a>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="print-area hidden bg-white text-black">
        <style>{'@media print { @page { size: A4; margin: 10mm; } }'}</style>
        <div className="grid grid-cols-2">
          {made.links.map((l) => (
            <div key={l.studentId} className="flex h-[66mm] break-inside-avoid flex-col justify-center border border-dashed border-black/50 p-3">
              {school && <p className="truncate text-center text-[12px] font-semibold">{school}</p>}
              <p className="text-center text-[12px]">Phiếu gửi phụ huynh, lớp {className}</p>
              <p className="text-center font-serif text-[17px] font-semibold">{l.fullName}</p>
              <div className="mt-1 flex items-center gap-2">
                <QrCode value={parentUrl(l.token)} className="size-[36mm] shrink-0" />
                <div className="text-[11.5px] leading-[16px]">
                  <p>Dùng máy ảnh điện thoại quét mã để xem tình hình học tập của con.</p>
                  <p className="mt-1">Dùng đến ngày {shortDate(made.expiresAt)}.</p>
                  <p className="mt-1 font-semibold">Đây là mã riêng của em, xin không chia sẻ cho người khác.</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={leave}
        onClose={() => setLeave(false)}
        title="Chưa in hoặc sao chép đường dẫn"
        description="Nếu rời đi bây giờ, thầy cô sẽ phải tạo lại đường dẫn mới."
        confirmLabel="Vẫn rời đi"
        tone="danger"
        onConfirm={onBack}
      />
    </div>
  );
}


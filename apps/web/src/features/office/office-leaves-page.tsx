'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { type RegisterStudent, useOfficeRegister } from './api';
import { type StudentLeave, useDesk, useStudentLeaves } from './desk-api';
import { download, errText, PeriodPicker, periodText, PhoneLink, RangePicker, RANGES, RowActions, RowButton, spanText, StudentPicker } from './desk-ui';
import { todayVN } from './office-lib';

const REASONS = ['Ốm', 'Đi khám bệnh', 'Việc gia đình', 'Nhà có tang', 'Tai nạn', 'Tham gia thi, hoạt động của trường'];

/** Phụ huynh gọi báo nghỉ: ghi một lần, giáo viên mở điểm danh đã thấy sẵn */
export function OfficeLeavesPage() {
  const [range, setRange] = useState(RANGES.today);
  const [classId, setClassId] = useState('');
  const [form, setForm] = useState<StudentLeave | 'new' | null>(null);
  const [removing, setRemoving] = useState<StudentLeave | null>(null);
  const reg = useOfficeRegister();
  const q = useStudentLeaves({ ...range, classId: classId || undefined });
  const desk = useDesk();
  const classes = [...new Map((reg.data?.students ?? []).map((s) => [s.classId, s.className])).entries()];
  const items = q.data?.items ?? [];
  const remove = async () => {
    try {
      await desk.mutateAsync({ path: `/student-leaves/${removing!.id}`, method: 'DELETE' });
      toast.success('Đã xóa đơn');
    } catch (e) {
      toast.error(errText(e, 'Không xóa được'));
    }
    setRemoving(null);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Đơn xin nghỉ học"
        description="Phụ huynh báo nghỉ thì ghi ở đây. Khi giáo viên mở trang Điểm danh, em đó được chọn sẵn vắng có phép kèm lý do."
        actions={
          <Button onClick={() => setForm('new')}>
            <Plus aria-hidden className="size-4" /> Ghi đơn
          </Button>
        }
      />
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <RangePicker value={range} onChange={setRange} presets={['today', 'week', 'month']} />
        <Select aria-label="Lớp" value={classId} onChange={(e) => setClassId(e.target.value)} className="!w-40">
          <option value="">Tất cả lớp</option>
          {classes.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Button variant="secondary" disabled={!items.length} onClick={() => download(`/office/student-leaves/export?from=${range.from}&to=${range.to}${classId ? `&classId=${classId}` : ''}`, 'Đơn xin nghỉ.xlsx')}>
          <Download aria-hidden className="size-4" /> Tải Excel
        </Button>
      </div>
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={6} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.data && !items.length && <EmptyState title="Không có đơn nào trong thời gian này" description="Bấm Ghi đơn khi phụ huynh gọi điện hoặc nộp đơn giấy." />}
        {items.length > 0 && (
          <div className={cn(q.isPlaceholderData && 'opacity-60')}>
            <Table grid>
              <thead>
                <tr>
                  <Th>Học sinh</Th>
                  <Th>Lớp</Th>
                  <Th>Thời gian</Th>
                  <Th>Lý do</Th>
                  <Th>Phụ huynh</Th>
                  <Th>Điểm danh</Th>
                  <Th>Thao tác</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((l) => (
                  <tr key={l.id}>
                    <Td>
                      <Link href={`/office/students/${l.studentId}`} className="font-medium hover:text-navy-700 hover:underline">
                        {l.fullName}
                      </Link>
                    </Td>
                    <Td>{l.className || 'Đã rời lớp'}</Td>
                    <Td>
                      <span className="tabular block">{spanText(l.fromDate, l.toDate)}</span>
                      <span className="text-[13px] text-muted">{periodText(l.periods)}</span>
                    </Td>
                    <Td>
                      {l.reason}
                      {l.reportedBy && <span className="block text-[13px] text-muted">{l.reportedBy} báo</span>}
                    </Td>
                    <Td>
                      {l.guardian ? (
                        <>
                          <span className="block text-[13px]">{l.guardian.name || 'Phụ huynh'}</span>
                          <PhoneLink phone={l.guardian.phone} name={l.guardian.name || 'phụ huynh'} />
                        </>
                      ) : (
                        <span className="text-[13px] text-muted">Chưa có số</span>
                      )}
                    </Td>
                    <Td>
                      <span className="flex flex-col items-start gap-1">
                        {l.unexcused > 0 && <Badge tone="critical">Giáo viên ghi không phép {l.unexcused} lần</Badge>}
                        {l.present > 0 && <Badge tone="warning">Vẫn đi học {l.present} buổi</Badge>}
                        {!l.unexcused && !l.present && <span className="text-muted">—</span>}
                      </span>
                    </Td>
                    <Td>
                      <RowActions>
                        <RowButton onClick={() => setForm(l)}>Sửa</RowButton>
                        <RowButton danger onClick={() => setRemoving(l)}>
                          Xóa
                        </RowButton>
                      </RowActions>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </div>
      {form && <LeaveForm leave={form === 'new' ? null : form} students={reg.data?.students ?? []} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={desk.isPending}
        tone="danger"
        title="Xóa đơn xin nghỉ?"
        confirmLabel="Xóa"
        description={removing && `Đơn của ${removing.fullName}, ${spanText(removing.fromDate, removing.toDate)}. Điểm danh giáo viên đã lưu thì không đổi.`}
      />
    </div>
  );
}

function LeaveForm({ leave, students, onClose }: { leave: StudentLeave | null; students: RegisterStudent[]; onClose: () => void }) {
  const [student, setStudent] = useState<RegisterStudent | null>(leave ? (students.find((s) => s.id === leave.studentId) ?? null) : null);
  const [from, setFrom] = useState(leave?.fromDate ?? todayVN());
  const [to, setTo] = useState(leave?.toDate ?? todayVN());
  const [periods, setPeriods] = useState<number[]>(leave?.periods ?? []);
  const [reason, setReason] = useState(leave?.reason ?? '');
  const [by, setBy] = useState(leave?.reportedBy ?? '');
  const [error, setError] = useState('');
  const desk = useDesk();
  const guardian = student?.guardian ? [student.guardian.relation, student.guardian.name].filter(Boolean).join(' ') : '';
  const save = async () => {
    setError('');
    const studentId = leave?.studentId ?? student?.id;
    if (!studentId) return setError('Chọn học sinh.');
    if (!from || !to || to < from) return setError('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
    if (!reason.trim()) return setError('Nhập lý do nghỉ.');
    try {
      const r = await desk.mutateAsync({ path: leave ? `/student-leaves/${leave.id}` : '/student-leaves', method: leave ? 'PUT' : 'POST', body: { studentId, fromDate: from, toDate: to, periods, reason, reportedBy: by } });
      toast.success(r.told ? 'Đã lưu. Có giáo viên đã ghi không phép, hệ thống vừa báo để họ sửa.' : 'Đã lưu đơn');
      onClose();
    } catch (e) {
      setError(errText(e, 'Không lưu được'));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!desk.isPending}
      title={leave ? `Sửa đơn của ${leave.fullName}` : 'Ghi đơn xin nghỉ'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={save} loading={desk.isPending}>
            Lưu
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {!leave && <StudentPicker value={student} onChange={setStudent} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Từ ngày" required>
            {(p) => (
              <Input
                {...p}
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (to < e.target.value) setTo(e.target.value);
                }}
              />
            )}
          </Field>
          <Field label="Đến hết ngày" required>
            {(p) => <Input {...p} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}
          </Field>
        </div>
        <PeriodPicker value={periods} onChange={setPeriods} />
        <Field label="Lý do" required>
          {(p) => <Input {...p} list="leave-reasons" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        <datalist id="leave-reasons">
          {REASONS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <Field label="Người báo">{(p) => <Input {...p} value={by} maxLength={120} onChange={(e) => setBy(e.target.value)} placeholder="VD: mẹ gọi điện, nộp đơn giấy" />}</Field>
        {guardian && by !== guardian && (
          <button type="button" onClick={() => setBy(guardian)} className="-mt-2 justify-self-start text-[13px] text-navy-700 hover:underline">
            Điền {guardian}
          </button>
        )}
        {error && (
          <p role="alert" className="text-sm text-critical">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

'use client';

import Link from 'next/link';
import { Eraser } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Figure, PageHeader, SectionRule, Td, Th } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { ApiError } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import { formatBytes, useAdminStats, useCleanupNow } from './content-api';

/** Gói Supabase Free giới hạn 500 MB cho database. */
const DB_LIMIT = 500 * 1024 * 1024;

const TABLE_LABELS: Record<string, string> = {
  assignments: 'Đề, bài tập, trò chơi',
  audit_logs: 'Nhật ký hoạt động',
  refresh_tokens: 'Phiên đăng nhập',
  password_reset_tokens: 'Mã đặt lại mật khẩu',
  timetable_entries: 'Thời khoá biểu',
  users: 'Tài khoản',
  profiles: 'Hồ sơ người dùng',
  submissions: 'Bài làm của học sinh',
  submission_answers: 'Câu trả lời của học sinh',
  notifications: 'Thông báo',
  notification_recipients: 'Người nhận thông báo',
  lesson_plans: 'Giáo án',
  lesson_plan_versions: 'Phiên bản giáo án',
  lesson_activities: 'Hoạt động trong giáo án',
  classes: 'Lớp học',
  class_members: 'Học sinh trong lớp',
  students: 'Học sinh',
  teachers: 'Giáo viên',
  attendance_records: 'Điểm danh',
  attendance_sessions: 'Buổi điểm danh',
  attendance_audit_logs: 'Lịch sử sửa điểm danh',
  resources: 'Học liệu',
  files: 'Tệp đã tải lên',
  grades: 'Điểm',
  practice_exercises: 'Bài thực hành',
  ai_conversations: 'Hội thoại trợ lý AI',
  ai_messages: 'Tin nhắn trợ lý AI',
  ai_usage_logs: 'Lượt dùng AI',
  curriculum_lessons: 'Bài trong chương trình',
  curriculum_units: 'Chương trong chương trình',
  curricula: 'Chương trình dạy',
  calendar_events: 'Sự kiện lịch',
  system_settings: 'Cài đặt hệ thống',
};

export function AdminOverviewPage() {
  const q = useAdminStats();
  const cleanup = useCleanupNow();

  const runCleanup = async () => {
    try {
      const r = await cleanup.mutateAsync();
      toast.success(`Đã dọn ${r.auditLogs} dòng nhật ký cũ, ${r.refreshTokens} phiên đăng nhập hết hạn, ${r.resetTokens} mã đặt lại mật khẩu.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không dọn được dữ liệu');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Quản trị hệ thống"
        title="Tổng quan & dung lượng"
        description="Toàn bộ nội dung trong hệ thống và database đang dùng bao nhiêu dung lượng."
      />
      {q.isPending && <ListSkeleton rows={8} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} className="mt-6" />}
      {q.isSuccess && (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <section className="min-w-0">
            <SectionRule title="Nội dung" aside={<Link href="/admin/content" className="text-navy-700 hover:underline">Quản lý nội dung →</Link>} />
            <Figure label="Giáo viên" value={q.data.counts.teachers} />
            <Figure label="Học sinh" value={q.data.counts.students} />
            <Figure label="Lớp học" value={q.data.counts.classes} />
            <Figure label="Đề & bài kiểm tra" value={q.data.counts.exams} />
            <Figure label="Trò chơi học tập" value={q.data.counts.games} />
            <Figure label="Bài thực hành" value={q.data.counts.scratch} />
            <Figure label="Giáo án" value={q.data.counts.lessonPlans} />
            <Figure label="Bài làm đã nộp" value={q.data.counts.submissions} />
            <Figure label="Tệp đã tải lên" value={q.data.counts.files} note={formatBytes(q.data.fileBytes)} />
          </section>

          <section className="min-w-0">
            <SectionRule title="Database" />
            <DbBar bytes={q.data.database.bytes} />
            <div className="mt-5 rounded-sm border border-ivory-300 bg-ivory-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-ink">Tự động dọn dữ liệu cũ</div>
                  <p className="mt-1 text-[13px] text-muted">
                    Nhật ký hoạt động cũ hơn <b>{q.data.maintenance.auditRetentionDays} ngày</b> và phiên đăng nhập hết hạn được xoá tự động mỗi 6 giờ (và mỗi lần máy chủ khởi
                    động). Hiện có <b className="tabular">{q.data.counts.auditLogs}</b> dòng nhật ký.
                  </p>
                  {q.data.maintenance.last && (
                    <p className="mt-1 text-[12px] text-subtle">
                      Lần dọn gần nhất: {dateTime(q.data.maintenance.last.ranAt)} — {q.data.maintenance.last.auditLogs} nhật ký, {q.data.maintenance.last.refreshTokens} phiên
                    </p>
                  )}
                </div>
                <Button variant="secondary" size="sm" onClick={runCleanup} loading={cleanup.isPending}>
                  <Eraser aria-hidden className="size-4" /> Dọn ngay
                </Button>
              </div>
            </div>
            {q.data.deleted.assignments + q.data.deleted.lessonPlans + q.data.deleted.classes > 0 && (
              <p className="mt-3 text-[12.5px] text-subtle">
                Đã xoá (còn giữ để khôi phục lịch sử): {q.data.deleted.assignments} đề/bài, {q.data.deleted.lessonPlans} giáo án, {q.data.deleted.classes} lớp.
              </p>
            )}

            <SectionRule title="Bảng lớn nhất" className="mt-8" />
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <Th>Dữ liệu</Th>
                  <Th align="right">Số dòng</Th>
                  <Th align="right">Dung lượng</Th>
                </tr>
              </thead>
              <tbody>
                {q.data.database.tables.map((t) => (
                  <tr key={t.name}>
                    <Td>
                      <div className="text-[13.5px] text-ink">{TABLE_LABELS[t.name] ?? t.name}</div>
                      <div className="font-mono text-[11px] text-subtle">{t.name}</div>
                    </Td>
                    <Td align="right" className="tabular text-[13px] text-muted">
                      {t.rows.toLocaleString('vi-VN')}
                    </Td>
                    <Td align="right" className="tabular text-[13px] font-medium">
                      {formatBytes(t.bytes)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[12px] text-subtle">Số dòng là ước lượng của PostgreSQL, cập nhật sau mỗi lần database tự bảo trì.</p>
          </section>
        </div>
      )}
    </div>
  );
}

function DbBar({ bytes }: { bytes: number }) {
  const pct = Math.min(100, (bytes / DB_LIMIT) * 100);
  const tone = pct > 85 ? 'bg-critical' : pct > 60 ? 'bg-warning' : 'bg-positive';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="tabular font-serif text-2xl font-semibold text-navy-900">{formatBytes(bytes)}</span>
        <span className="text-[13px] text-muted">/ 500 MB (gói Supabase Free) · {pct < 1 ? pct.toFixed(1) : pct.toFixed(0)}%</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-ivory-200" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Dung lượng database đã dùng">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
    </div>
  );
}

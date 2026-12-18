'use client';

import { useState } from 'react';
import { Select } from '@/components/ui/field';
import { PageHeader, Pagination, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { dateTime } from '@/lib/format';
import { useAuditLogs } from './api';

const GROUPS: [string, string][] = [
  ['', 'Tất cả hoạt động'],
  ['auth.', 'Đăng nhập & bảo mật'],
  ['class.', 'Lớp học'],
  ['student.', 'Học sinh'],
  ['user.', 'Tài khoản'],
  ['academic_year.', 'Năm học'],
  ['school.', 'Trường'],
  ['assignment.', 'Đề & bài tập'],
  ['admin.', 'Thao tác quản trị'],
];

export function AuditPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const q = useAuditLogs({ page, action: action || undefined });

  return (
    <div>
      <PageHeader
        eyebrow="Quản trị hệ thống"
        title="Nhật ký hoạt động"
        description="Ghi lại thao tác quan trọng: ai, làm gì, lúc nào. Không lưu mật khẩu, token hay thông tin cá nhân chi tiết của học sinh. Nhật ký cũ hơn 2 ngày được xoá tự động cho nhẹ database."
      />
      <Select aria-label="Nhóm hoạt động" value={action} onChange={(e) => (setAction(e.target.value), setPage(1))} className="mt-6 w-64">
        {GROUPS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={10} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data.items.length === 0 && <EmptyState title="Chưa có hoạt động nào" />}
        {q.isSuccess && q.data.items.length > 0 && (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Thời điểm</Th>
                  <Th>Người thực hiện</Th>
                  <Th>Hành động</Th>
                  <Th>Đối tượng</Th>
                  <Th>Chi tiết</Th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((a) => (
                  <tr key={a.id}>
                    <Td className="tabular whitespace-nowrap text-[13px] text-muted">{dateTime(a.createdAt)}</Td>
                    <Td className="text-[13px]">{a.actor ? (a.actor.fullName ?? a.actor.login) : <span className="text-subtle">Hệ thống</span>}</Td>
                    <Td className="font-mono text-[12px]">{a.action}</Td>
                    <Td className="text-[12px] text-subtle">
                      {a.entityType}
                      {a.entityId ? ` · ${a.entityId.slice(0, 8)}` : ''}
                    </Td>
                    <Td className="max-w-xs truncate font-mono text-[11.5px] text-subtle" >
                      {Object.keys(a.metadata ?? {}).length ? JSON.stringify(a.metadata) : '—'}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={q.data.meta.page} totalPages={q.data.meta.totalPages} total={q.data.meta.total} onChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

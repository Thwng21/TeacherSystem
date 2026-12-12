'use client';

import Link from 'next/link';
import { ArrowRightLeft, KeyRound, MoreHorizontal, UserCheck, UserX } from 'lucide-react';
import { Menu, MenuItem } from '@/components/ui/menu';
import { Table, Td, Th } from '@/components/ui/page';
import { AccountBadge } from '@/features/students/account-badge';
import { GENDER_LABEL, relativeTime, shortDate } from '@/lib/format';
import type { RosterRow } from '@/types/api';

export type RosterAction = 'reset' | 'transfer' | 'deactivate' | 'activate';

export function RosterTable({
  rows,
  historical,
  onAction,
}: {
  rows: RosterRow[];
  historical?: boolean;
  onAction: (action: RosterAction, row: RosterRow) => void;
}) {
  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-12">STT</Th>
          <Th>Họ và tên</Th>
          <Th>Mã học sinh</Th>
          <Th>Ngày sinh</Th>
          <Th>Giới tính</Th>
          {historical ? <Th>Rời lớp</Th> : <Th>Tài khoản</Th>}
          {!historical && <Th>Đăng nhập gần nhất</Th>}
          {!historical && (
            <Th className="w-10">
              <span className="sr-only">Thao tác</span>
            </Th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.memberId} className="hover:bg-ivory-100/60">
            <Td className="tabular text-subtle">{i + 1}</Td>
            <Td>
              <Link href={`/teacher/students/${r.studentId}`} className="font-medium text-ink hover:text-navy-700 hover:underline">
                {r.fullName}
              </Link>
            </Td>
            <Td className="tabular font-mono text-[12.5px] tracking-wide text-muted">{r.studentCode}</Td>
            <Td className="tabular text-muted">{shortDate(r.dateOfBirth)}</Td>
            <Td className="text-muted">{r.gender ? GENDER_LABEL[r.gender] : '—'}</Td>
            {historical ? (
              <Td className="text-muted">
                {r.membershipStatus === 'TRANSFERRED' ? 'Chuyển lớp' : 'Rời lớp'} · {shortDate(r.leftAt)}
              </Td>
            ) : (
              <Td>
                <AccountBadge status={r.accountStatus} locked={r.locked} lastLoginAt={r.lastLoginAt} mustChangePassword={r.mustChangePassword} />
              </Td>
            )}
            {!historical && (
              <Td className="text-[13px] text-subtle" >
                <span suppressHydrationWarning>{relativeTime(r.lastLoginAt)}</span>
              </Td>
            )}
            {!historical && (
              <Td align="right">
                <Menu label={`Thao tác với ${r.fullName}`} trigger={<MoreHorizontal aria-hidden className="size-4" />}>
                  {(close) => (
                    <>
                      <MenuItem
                        onSelect={() => {
                          close();
                          onAction('reset', r);
                        }}
                        disabled={r.accountStatus !== 'ACTIVE'}
                      >
                        <KeyRound aria-hidden /> Cấp lại mật khẩu
                      </MenuItem>
                      <MenuItem
                        onSelect={() => {
                          close();
                          onAction('transfer', r);
                        }}
                      >
                        <ArrowRightLeft aria-hidden /> Chuyển lớp
                      </MenuItem>
                      {r.accountStatus === 'ACTIVE' ? (
                        <MenuItem
                          tone="critical"
                          onSelect={() => {
                            close();
                            onAction('deactivate', r);
                          }}
                        >
                          <UserX aria-hidden /> Ngừng kích hoạt tài khoản
                        </MenuItem>
                      ) : (
                        <MenuItem
                          onSelect={() => {
                            close();
                            onAction('activate', r);
                          }}
                        >
                          <UserCheck aria-hidden /> Kích hoạt lại tài khoản
                        </MenuItem>
                      )}
                    </>
                  )}
                </Menu>
              </Td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, ShieldAlert } from 'lucide-react';
import type { StudentCredential } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Table, Td, Th } from '@/components/ui/page';
import { saveBlob } from '@/lib/api-client';
import { csvCell } from '@/lib/csv';

function toCsv(rows: StudentCredential[]): Blob {
  const esc = csvCell;
  const lines = [['Lớp', 'Mã học sinh', 'Họ và tên', 'Mật khẩu tạm'].map(esc).join(',')];
  for (const r of rows) lines.push([r.className ?? '', r.studentCode, r.fullName, r.temporaryPassword].map(esc).join(','));
  // BOM để Excel đọc đúng tiếng Việt
  return new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

/** Phiếu in cắt rời — mỗi học sinh một ô. Render ra ngoài dialog để lệnh in chỉ lấy vùng này. */
function PrintSlips({ rows }: { rows: StudentCredential[] }) {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  return createPortal(
    <div className="print-area hidden bg-white p-6 text-black">
      <div className="grid grid-cols-2 gap-0">
        {rows.map((r) => (
          <div key={r.studentId} className="break-inside-avoid border border-dashed border-gray-400 p-4" style={{ fontFamily: 'var(--font-be-vietnam)' }}>
            <div className="flex items-baseline justify-between text-[11px] uppercase tracking-wider text-gray-500">
              <span>TeacherOS · Phiếu tài khoản</span>
              <span>Lớp {r.className}</span>
            </div>
            <div className="mt-2 text-[15px] font-semibold">{r.fullName}</div>
            <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-[13px]">
              <span className="text-gray-500">Mã học sinh</span>
              <span className="font-mono text-[15px] font-bold tracking-wider">{r.studentCode}</span>
              <span className="text-gray-500">Mật khẩu tạm</span>
              <span className="font-mono text-[15px] font-bold tracking-wider">{r.temporaryPassword}</span>
            </div>
            <p className="mt-2 text-[11px] leading-4 text-gray-600">
              Đăng nhập tại {origin}/login → chọn “Học sinh”. Lần đầu đăng nhập em sẽ đặt mật khẩu mới. Không cho bạn khác xem phiếu này.
            </p>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}

export function CredentialsSheet({
  credentials,
  title = 'Phiếu tài khoản học sinh',
  onClose,
  extra,
}: {
  credentials: StudentCredential[] | null;
  title?: string;
  onClose: () => void;
  extra?: React.ReactNode;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const open = !!credentials;
  useEffect(() => setConfirmed(false), [credentials]);
  if (!credentials) return null;

  const filename = `tai-khoan-${credentials[0]?.className ?? 'hoc-sinh'}-${new Date().toISOString().slice(0, 10)}.csv`;

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={title}
        size="lg"
        dismissible={false}
        description={`${credentials.length} tài khoản. Mật khẩu tạm chỉ hiển thị một lần và không được lưu trên hệ thống.`}
        footer={
          <>
            <label className="mr-auto flex items-center gap-2 text-[13px] text-muted">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="size-4 accent-navy-900" />
              Tôi đã in hoặc lưu phiếu tài khoản
            </label>
            <Button variant="secondary" onClick={() => saveBlob(toCsv(credentials), filename)}>
              <Download aria-hidden className="size-4" /> Tải CSV
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden className="size-4" /> In phiếu
            </Button>
            <Button onClick={onClose} disabled={!confirmed}>
              Đóng
            </Button>
          </>
        }
      >
        <div className="mb-4 flex gap-3 border-l-2 border-warning bg-warning-soft/70 px-3 py-2.5 text-[13px] text-warning">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            Sau khi đóng cửa sổ này, thầy/cô sẽ không xem lại được các mật khẩu tạm. Nếu học sinh làm mất phiếu, hãy dùng “Cấp lại mật khẩu”.
            Khi phát phiếu, mỗi em chỉ nên nhận phiếu của mình.
          </p>
        </div>
        {extra}
        {credentials.length > 0 ? (
          <Table>
            <thead>
              <tr>
                <Th>Mã học sinh</Th>
                <Th>Họ và tên</Th>
                <Th>Lớp</Th>
                <Th>Mật khẩu tạm</Th>
              </tr>
            </thead>
            <tbody>
              {credentials.map((c) => (
                <tr key={c.studentId}>
                  <Td className="tabular font-mono text-[13px] tracking-wide">{c.studentCode}</Td>
                  <Td>{c.fullName}</Td>
                  <Td className="text-muted">{c.className}</Td>
                  <Td className="font-mono text-[14px] font-semibold tracking-wider text-navy-900">{c.temporaryPassword}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <p className="text-muted">Không có tài khoản mới nào được tạo.</p>
        )}
      </Dialog>
      {credentials.length > 0 && <PrintSlips rows={credentials} />}
    </>
  );
}

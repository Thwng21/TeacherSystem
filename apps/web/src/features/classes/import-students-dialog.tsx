'use client';

import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Table, Td, Th } from '@/components/ui/page';
import { ApiError, downloadFile } from '@/lib/api-client';
import { GENDER_LABEL, shortDate } from '@/lib/format';
import type { EnrollResult, ImportResponse } from '@/types/api';
import { useImportStudents } from './api';

/**
 * Nhập danh sách lớp 2 bước: (1) tải file → máy chủ kiểm tra và trả bản xem trước (dryRun),
 * (2) giáo viên xác nhận → ghi toàn bộ trong một transaction. Có lỗi ở bất kỳ dòng nào → không ghi gì.
 */
export function ImportStudentsDialog({
  open,
  onClose,
  classId,
  className,
  onResult,
}: {
  open: boolean;
  onClose: () => void;
  classId: string;
  className: string;
  onResult: (r: EnrollResult) => void;
}) {
  const mutation = useImportStudents(classId);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResponse | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setFile(null);
      setPreview(null);
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const check = async (f: File) => {
    setFile(f);
    setPreview(null);
    try {
      setPreview(await mutation.mutateAsync({ file: f, dryRun: true }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không kiểm tra được file');
    }
  };

  const commit = async () => {
    if (!file) return;
    try {
      const res = await mutation.mutateAsync({ file, dryRun: false });
      onClose();
      if (res.result) onResult(res.result);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không nhập được danh sách');
    }
  };

  const fileErrors = preview?.errors.filter((e) => e.row === 0) ?? [];
  const rowErrors = preview?.errors.filter((e) => e.row > 0) ?? [];
  const canCommit = !!preview && preview.errors.length === 0 && preview.validRows.length > 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Nhập danh sách lớp ${className} từ Excel`}
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Hủy
          </Button>
          <Button onClick={commit} disabled={!canCommit} loading={mutation.isPending && !!preview}>
            Nhập {preview?.validRows.length ?? 0} học sinh
          </Button>
        </>
      }
    >
      <ol className="mb-5 space-y-1 text-[13px] text-muted">
        <li>
          1.{' '}
          <button
            type="button"
            className="font-medium text-navy-700 underline-offset-4 hover:underline"
            onClick={() => downloadFile(`/classes/${classId}/students/import-template`, `mau-danh-sach-${className}.xlsx`).catch((e) => toast.error(e.message))}
          >
            Tải file mẫu
          </button>{' '}
          gồm các cột <b>STT · MHS · Tên học sinh · Mật khẩu</b> và <b>phụ huynh, số điện thoại, địa chỉ</b> (không bắt buộc).
        </li>
        <li className="pl-4 text-[12.5px] text-subtle">
          <b>MHS</b> là tên đăng nhập của học sinh (ví dụ 6101), <b>Mật khẩu</b> là mật khẩu lần đầu. Để trống thì hệ thống tự cấp. Chỉ cột Tên học sinh là bắt buộc.
        </li>
        <li className="pl-4 text-[12.5px] text-subtle">Lớp đã có học sinh: điền đúng MHS, tên và cột phụ huynh rồi nhập lại, hệ thống chỉ bổ sung liên hệ, không tạo tài khoản mới.</li>
        <li>2. Chọn file đã điền. Hệ thống kiểm tra từng dòng trước khi ghi.</li>
        <li>3. Xác nhận để tạo tài khoản và in phiếu cho học sinh.</li>
      </ol>

      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="sr-only"
        aria-label="Chọn file Excel"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void check(f);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-full items-center gap-4 border border-dashed border-ivory-300 bg-white px-5 py-5 text-left hover:border-navy-300 hover:bg-ivory-100/50"
      >
        {file ? <FileSpreadsheet aria-hidden className="size-6 text-positive" /> : <Upload aria-hidden className="size-6 text-subtle" />}
        <span>
          <span className="block font-medium text-ink">{file ? file.name : 'Chọn file .xlsx'}</span>
          <span className="block text-[13px] text-subtle">
            {mutation.isPending && !preview ? 'Đang kiểm tra…' : file ? 'Bấm để chọn file khác' : 'Tối đa 200 học sinh, dung lượng dưới 2 MB'}
          </span>
        </span>
      </button>

      {preview && (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap gap-2">
            <Badge tone="positive">{preview.validRows.length} dòng hợp lệ</Badge>
            {preview.errors.length > 0 && <Badge tone="critical">{preview.errors.length} lỗi</Badge>}
          </div>
          {fileErrors.map((e, i) => (
            <p key={i} role="alert" className="mb-2 border-l-2 border-critical bg-critical-soft/60 px-3 py-2 text-[13px] text-critical">
              {e.message}
            </p>
          ))}
          {rowErrors.length > 0 && (
            <div className="mb-4">
              <p className="mb-1 text-[13px] font-medium text-critical">Sửa các dòng sau trong file rồi chọn lại:</p>
              <ul className="max-h-40 overflow-y-auto border-l-2 border-critical pl-3 text-[13px]">
                {rowErrors.map((e) => (
                  <li key={e.row} className="py-0.5">
                    <span className="tabular font-medium">Dòng {e.row}:</span> <span className="text-muted">{e.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.validRows.length > 0 && (
            <div className="max-h-72 overflow-y-auto">
              <Table>
                <thead>
                  <tr>
                    <Th>Dòng</Th>
                    <Th>Họ và tên</Th>
                    <Th>Ngày sinh</Th>
                    <Th>Giới tính</Th>
                    <Th>Mã học sinh</Th>
                    <Th>Mật khẩu</Th>
                    <Th>Phụ huynh</Th>
                  </tr>
                </thead>
                <tbody>
                  {preview.validRows.map((r) => (
                    <tr key={r.row}>
                      <Td className="tabular text-subtle">{r.row}</Td>
                      <Td>{r.fullName}</Td>
                      <Td className="tabular">{shortDate(r.dateOfBirth)}</Td>
                      <Td>{r.gender ? GENDER_LABEL[r.gender] : '—'}</Td>
                      <Td className="font-mono text-[12px]">{r.studentCode ?? <span className="font-sans text-subtle">Tự sinh</span>}</Td>
                      <Td className="text-[12.5px]">{r.hasPassword ? <span className="text-leaf-600">Theo file</span> : <span className="text-subtle">Tự sinh</span>}</Td>
                      <Td className="text-[12.5px]">{r.guardians?.length ? r.guardians.map((g) => [g.name || g.relation, g.phone].filter(Boolean).join(' · ')).join('; ') : '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { Download, ExternalLink, FileImage, FileSpreadsheet, FileText, FileVideo, Link2, Presentation, Puzzle, Send, Trash2, Upload, File as FileIcon, BookOpenCheck } from 'lucide-react';
import { toast } from 'sonner';
import { getLibLesson, LIB_FILE_EXTENSIONS, LIB_MAX_FILE_MB } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { errMsg } from '@/features/assignments/shared-ui';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useCreateResource, useDeleteResource, type LibFileMeta, type LibResource, type ResourceType } from './api';
import { ShareDialog } from './share-dialog';

export const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function ResourceIcon({ type, file, className }: { type: ResourceType; file?: LibFileMeta | null; className?: string }) {
  const ext = file?.name.split('.').pop()?.toLowerCase();
  const [Icon, tint] =
    type === 'LESSON'
      ? [BookOpenCheck, 'bg-leaf-100 text-leaf-600']
      : type === 'PDF'
        ? [FileText, 'bg-critical-soft text-critical']
        : type === 'DOCX'
          ? [FileText, 'bg-sky-100 text-sky-600']
          : type === 'PPTX'
            ? [Presentation, 'bg-coral-100 text-coral-600']
            : type === 'IMAGE'
              ? [FileImage, 'bg-grape-100 text-grape-600']
              : type === 'VIDEO'
                ? [FileVideo, 'bg-rose-100 text-rose-600']
                : type === 'SCRATCH'
                  ? [Puzzle, 'bg-amber-100 text-amber-600']
                  : type === 'LINK'
                    ? [Link2, 'bg-teal-100 text-teal-600']
                    : ext === 'xls' || ext === 'xlsx'
                      ? [FileSpreadsheet, 'bg-leaf-100 text-leaf-600']
                      : [FileIcon, 'bg-ivory-100 text-muted'];
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', tint, className)}>
      <Icon aria-hidden className="size-5" />
    </span>
  );
}

/** Thêm tài liệu: tải file hoặc dán link; có thể gắn sẵn vào một bài trong danh mục. */
export function ResourceForm({ lessonKey, grade, onDone }: { lessonKey?: string; grade?: number; onDone?: () => void }) {
  const create = useCreateResource();
  const [mode, setMode] = useState<'file' | 'link'>('file');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim() || file?.name.replace(/\.[^.]+$/, '') || '';
    if (!name) return toast.error('Nhập tên tài liệu');
    if (mode === 'file' && !file) return toast.error('Chọn file để tải lên');
    if (mode === 'link' && !/^https?:\/\//i.test(url.trim())) return toast.error('Đường link phải bắt đầu bằng http:// hoặc https://');
    if (file && file.size > LIB_MAX_FILE_MB * 1024 * 1024) return toast.error(`File tối đa ${LIB_MAX_FILE_MB} MB`);
    try {
      await create.mutateAsync({ title: name, description: desc.trim(), url: mode === 'link' ? url.trim() : undefined, file: mode === 'file' ? file : null, lessonKey, gradeLevel: grade });
      toast.success('Đã thêm tài liệu vào kho');
      setTitle('');
      setDesc('');
      setUrl('');
      setFile(null);
      if (ref.current) ref.current.value = '';
      onDone?.();
    } catch (err) {
      toast.error(errMsg(err, 'Không thêm được tài liệu'));
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-sm border border-ivory-300 bg-white p-4">
      <div className="inline-flex rounded-xs border border-ivory-300" role="group" aria-label="Loại tài liệu">
        {(
          [
            ['file', 'Tải file lên', Upload],
            ['link', 'Dán đường link', Link2],
          ] as const
        ).map(([m, label, Icon]) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] first:rounded-l-xs last:rounded-r-xs', mode === m ? 'bg-navy-700 text-white' : 'hover:bg-ivory-100')}>
            <Icon aria-hidden className="size-4" /> {label}
          </button>
        ))}
      </div>
      {mode === 'file' ? (
        <div>
          <input
            ref={ref}
            type="file"
            accept={LIB_FILE_EXTENSIONS.join(',')}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full min-w-0 text-sm file:mr-3 file:rounded-xs file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-ivory-50"
          />
          <p className="mt-1 text-[12px] text-subtle">
            PDF, Word, PowerPoint, Excel, ảnh, video MP4, Scratch .sb3, Python .py, ZIP… tối đa {LIB_MAX_FILE_MB} MB.
          </p>
        </div>
      ) : (
        <Field label="Đường link" hint="YouTube, Google Drive, dự án Scratch, trang web học tập…">
          {(p) => <Input {...p} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />}
        </Field>
      )}
      <Field label="Tên tài liệu" hint={mode === 'file' ? 'Để trống sẽ lấy theo tên file.' : undefined}>
        {(p) => <Input {...p} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label="Mô tả / lời dặn">{(p) => <Textarea {...p} rows={2} maxLength={3000} value={desc} onChange={(e) => setDesc(e.target.value)} />}</Field>
      <Button type="submit" loading={create.isPending}>
        <Upload aria-hidden className="size-4" /> Thêm vào kho
      </Button>
    </form>
  );
}

/** Một dòng tài liệu của giáo viên: mở/tải, giao lớp, xoá. */
export function ResourceRow({ r, showLesson = true }: { r: LibResource; showLesson?: boolean }) {
  const del = useDeleteResource();
  const [sharing, setSharing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const lesson = r.lessonKey ? getLibLesson(r.lessonKey) : undefined;
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <ResourceIcon type={r.type} file={r.file} />
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate font-medium text-navy-900">{r.title}</p>
        <p className="truncate text-[12.5px] text-muted">
          {r.file ? `${r.file.name} · ${fmtSize(r.file.size)}` : r.url}
          {showLesson && lesson && (
            <>
              {' · '}
              <Link href={`/teacher/library/${lesson.slug}`} className="text-sky-600 hover:underline">
                Tin {lesson.grade}
                {lesson.no ? ` – Bài ${lesson.no}` : ''}
              </Link>
            </>
          )}
        </p>
        {r.classes.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-1">
            {r.classes.map((c) => (
              <span key={c.id} className="rounded-full bg-leaf-100 px-2 text-[11.5px] font-medium leading-5 text-leaf-600">
                {c.name}
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1">
        {r.file && (
          <Button size="sm" variant="ghost" onClick={() => void downloadFile(`/library/resources/${r.id}/file`, r.file!.name).catch((e) => toast.error(errMsg(e, 'Không tải được')))}>
            <Download aria-hidden className="size-4" /> Tải
          </Button>
        )}
        {r.url && (
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xs px-2.5 text-[13px] hover:bg-ivory-100">
            <ExternalLink aria-hidden className="size-4" /> Mở
          </a>
        )}
        <Button size="sm" variant="secondary" onClick={() => setSharing(true)}>
          <Send aria-hidden className="size-4" /> Giao lớp
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Xoá ${r.title}`} onClick={() => setRemoving(true)}>
          <Trash2 aria-hidden className="size-4 text-critical" />
        </Button>
      </div>
      <ShareDialog open={sharing} onClose={() => setSharing(false)} title={r.title} grade={r.gradeLevel} resource={r} />
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        title={`Xoá “${r.title}”?`}
        tone="danger"
        confirmLabel="Xoá"
        loading={del.isPending}
        description={r.classes.length ? `Tài liệu đang giao cho ${r.classes.length} lớp — học sinh sẽ không xem được nữa.` : 'Tài liệu sẽ bị xoá khỏi kho.'}
        onConfirm={async () => {
          try {
            await del.mutateAsync(r.id);
            toast.success('Đã xoá tài liệu');
            setRemoving(false);
          } catch (e) {
            toast.error(errMsg(e, 'Không xoá được'));
          }
        }}
      />
    </li>
  );
}

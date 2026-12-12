'use client';

import { useRef, type ClipboardEvent, type CSSProperties } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlignCenter, AlignLeft, AlignRight, ImagePlus, Loader2, WrapText, X } from 'lucide-react';
import { toast } from 'sonner';
import { QUESTION_IMAGE_EXTENSIONS, QUESTION_IMAGE_MAX_MB, questionImageUrl, type ImageAlign, type QuestionImage } from '@teacheros/shared';

const ALIGN_OPTS: { key: ImageAlign; label: string; Icon: typeof AlignLeft }[] = [
  { key: 'left', label: 'Trái', Icon: AlignLeft },
  { key: 'center', label: 'Giữa', Icon: AlignCenter },
  { key: 'right', label: 'Phải', Icon: AlignRight },
];
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { errMsg } from './shared-ui';

export function useUploadQuestionImage() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return api<{ id: string; url: string }>('/files/images', { method: 'POST', form });
    },
  });
}

/** Lấy file ảnh từ sự kiện dán (ảnh chụp màn hình, ảnh copy từ Word/web). */
export function imageFromPaste(e: ClipboardEvent): File | null {
  for (const item of Array.from(e.clipboardData?.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) return new File([f], f.name && f.name !== 'image.png' ? f.name : `anh-dan-${Date.now()}.png`, { type: f.type });
    }
  }
  return null;
}

function checkFile(f: File) {
  if (f.size > QUESTION_IMAGE_MAX_MB * 1024 * 1024) {
    toast.error(`Ảnh quá lớn (tối đa ${QUESTION_IMAGE_MAX_MB} MB)`);
    return false;
  }
  if (!f.type.startsWith('image/')) {
    toast.error('Chỉ nhận file ảnh PNG, JPG, GIF, WEBP');
    return false;
  }
  return true;
}

/** Hiển thị ảnh câu hỏi. */
export function QImg({ id, width, className, alt = 'Hình minh họa' }: { id: string; width?: number; className?: string; alt?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={questionImageUrl(id)} alt={alt} loading="lazy" className={cn('h-auto max-w-full rounded-xs border border-ivory-200 bg-white', className)} style={width ? { width: `${width}%` } : undefined} />
  );
}

/** Nội dung câu hỏi + ảnh minh họa (dùng ở mọi nơi hiển thị câu hỏi). */
export function QuestionPrompt({ q, className }: { q: { prompt: string; image?: QuestionImage | null }; className?: string }) {
  if (!q.prompt && !q.image) return null;
  const img = q.image;
  const align = img?.align ?? 'left';
  // Ảnh cạnh chữ: thả trôi sang trái/phải, chữ chạy bên cạnh (trên màn hình nhỏ thì xếp xuống dưới)
  if (img && img.wrap && align !== 'center') {
    return (
      <div className={cn('mb-3 flow-root', className)}>
        <div
          className={cn('mb-2 w-full sm:mb-1 sm:w-[var(--qimg-w)]', align === 'right' ? 'sm:float-right sm:ml-4' : 'sm:float-left sm:mr-4')}
          style={{ '--qimg-w': `${Math.min(img.width ?? 40, 60)}%` } as CSSProperties}
        >
          <QImg id={img.id} className="w-full" />
        </div>
        {q.prompt && <p className="whitespace-pre-wrap break-words font-medium text-ink">{q.prompt}</p>}
      </div>
    );
  }
  return (
    <div className={cn('mb-3', className)}>
      {q.prompt && <p className="whitespace-pre-wrap break-words font-medium text-ink">{q.prompt}</p>}
      {img && (
        <div className={cn('mt-2 flex', align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start')}>
          <QImg id={img.id} width={img.width ?? 60} className="min-w-[160px]" />
        </div>
      )}
    </div>
  );
}

/** Ô ảnh của câu hỏi trong trình soạn: thêm / thay / chỉnh cỡ / xóa. */
export function QuestionImageField({ value, onChange, uploading, onUpload }: { value: QuestionImage | null | undefined; onChange: (v: QuestionImage | null) => void; uploading: boolean; onUpload: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-2">
      <input
        ref={input}
        type="file"
        hidden
        accept={QUESTION_IMAGE_EXTENSIONS.join(',')}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && checkFile(f)) onUpload(f);
        }}
      />
      {value ? (
        <div className="flex flex-wrap items-start gap-3 rounded-sm border border-dashed border-ivory-300 bg-ivory-50 p-2">
          <div className="w-full max-w-[360px]">
            <QImg id={value.id} width={100} />
          </div>
          <div className="min-w-[180px] flex-1 space-y-2 text-[12.5px]">
            <label className="block">
              <span className="text-muted">Cỡ ảnh khi làm bài và khi in: {value.width ?? 60}% khổ giấy</span>
              <input type="range" min={15} max={100} step={5} value={value.width ?? 60} onChange={(e) => onChange({ ...value, width: Number(e.target.value) })} className="mt-1 block w-full accent-navy-700" />
            </label>
            <div>
              <span className="text-muted">Vị trí ảnh</span>
              <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Vị trí ảnh">
                {ALIGN_OPTS.map(({ key, label, Icon }) => {
                  const on = (value.align ?? 'left') === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => onChange({ ...value, align: key, wrap: key === 'center' ? false : value.wrap })}
                      className={cn('inline-flex items-center gap-1 rounded-xs border px-2 py-1', on ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white hover:bg-ivory-100')}
                    >
                      <Icon aria-hidden className="size-3.5" /> {label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!value.wrap}
                  disabled={(value.align ?? 'left') === 'center'}
                  title="Ảnh nằm một bên, chữ câu hỏi chạy bên cạnh"
                  onClick={() => onChange({ ...value, wrap: !value.wrap, width: !value.wrap && (value.width ?? 60) > 50 ? 40 : value.width })}
                  className={cn('inline-flex items-center gap-1 rounded-xs border px-2 py-1 disabled:opacity-40', value.wrap ? 'border-sky-600 bg-sky-100 text-sky-600' : 'border-ivory-300 bg-white hover:bg-ivory-100')}
                >
                  <WrapText aria-hidden className="size-3.5" /> Cạnh chữ
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => input.current?.click()} className="rounded-xs border border-ivory-300 bg-white px-2 py-1 hover:bg-ivory-100" disabled={uploading}>
                {uploading ? 'Đang tải…' : 'Đổi ảnh'}
              </button>
              <button type="button" onClick={() => onChange(null)} className="rounded-xs border border-ivory-300 bg-white px-2 py-1 text-critical hover:bg-ivory-100">
                Bỏ ảnh
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 rounded-xs border border-dashed border-ivory-300 px-2.5 py-1.5 text-[12.5px] text-muted hover:border-navy-300 hover:text-navy-700"
        >
          {uploading ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <ImagePlus aria-hidden className="size-3.5" />}
          {uploading ? 'Đang tải ảnh…' : 'Thêm ảnh minh họa'}
          <span className="hidden text-subtle sm:inline">(hoặc dán ảnh bằng Ctrl+V)</span>
        </button>
      )}
    </div>
  );
}

/** Nút ảnh nhỏ cho một phương án trắc nghiệm. */
export function OptionImageButton({ id, label, onChange }: { id: string | null | undefined; label: string; onChange: (id: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadQuestionImage();
  const send = async (f: File) => {
    if (!checkFile(f)) return;
    try {
      const r = await upload.mutateAsync(f);
      onChange(r.id);
    } catch (e) {
      toast.error(errMsg(e, 'Không tải được ảnh'));
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={QUESTION_IMAGE_EXTENSIONS.join(',')}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void send(f);
        }}
      />
      {id ? (
        <span className="relative shrink-0">
          <button type="button" onClick={() => input.current?.click()} title={`Đổi ảnh phương án ${label}`} className="block">
            <QImg id={id} className="h-9 w-12 object-cover" alt={`Ảnh phương án ${label}`} />
          </button>
          <button type="button" onClick={() => onChange(null)} aria-label={`Bỏ ảnh phương án ${label}`} className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-critical text-white">
            <X className="size-3" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={upload.isPending}
          aria-label={`Thêm ảnh cho phương án ${label}`}
          title={`Thêm ảnh cho phương án ${label}`}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xs text-subtle hover:bg-ivory-100 hover:text-navy-700"
        >
          {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
        </button>
      )}
    </>
  );
}

/** Dán ảnh vào câu hỏi: trả về handler onPaste cho thẻ bao câu hỏi. */
export function usePasteImage(onUpload: (f: File) => void) {
  return (e: ClipboardEvent) => {
    const f = imageFromPaste(e);
    if (!f) return;
    e.preventDefault();
    if (checkFile(f)) onUpload(f);
  };
}

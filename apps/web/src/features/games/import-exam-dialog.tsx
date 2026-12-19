'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, FileUp, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO, parseExamText, type ExamImportResult, type QuizItem, type TrueFalseItem } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { useCreateGame, useImportExamFile } from './api';
import { TEMPLATE_ICON } from './templates';

const SAMPLE = `Câu 1: Đơn vị nhỏ nhất đo lượng thông tin là
A. Byte
B. Bit
C. KB
D. MB
Đáp án: B

Câu 2: Thiết bị nào là thiết bị vào?
A. Màn hình  B. Loa  C. Bàn phím  D. Máy in
Đáp án: C`;

/** Nhập đề kiểm tra từ file Word/văn bản → tạo trò chơi Đố vui (hoặc Đúng/Sai) để thầy cô xem lại rồi giao. */
export function ImportExamDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const importFile = useImportExamFile();
  const create = useCreateGame();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<ExamImportResult | null>(null);
  const [title, setTitle] = useState('');
  // Đề trắc nghiệm có thể chơi dạng Đố vui hoặc các trò phản xạ (cùng dữ liệu câu hỏi + phương án)
  const [playAs, setPlayAs] = useState<'QUIZ' | 'BALLOONS' | 'RAIN' | 'WHACK'>('QUIZ');

  const reset = () => {
    setResult(null);
    setFileName('');
    setText('');
    setTitle('');
    setPlayAs('QUIZ');
    importFile.reset();
  };
  const close = () => {
    reset();
    onClose();
  };

  const accept = (r: ExamImportResult, fallbackTitle: string) => {
    setResult(r);
    setTitle(r.title || fallbackTitle);
  };

  const readFile = async (file: File) => {
    setFileName(file.name);
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.doc') || lower.endsWith('.pdf')) {
      toast.error(lower.endsWith('.pdf') ? 'File PDF: hãy mở file, chép nội dung rồi chọn “Dán nội dung”.' : 'File .doc cũ: mở bằng Word → Lưu thành → chọn .docx.');
      return;
    }
    try {
      const r = await importFile.mutateAsync(file);
      accept(r, file.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không đọc được file');
    }
  };

  const items = result ? ((result.data as { items: (QuizItem | TrueFalseItem)[] }).items ?? []) : [];

  const save = async () => {
    if (!result || items.length === 0) return;
    try {
      const g = await create.mutateAsync({ title: title.trim().slice(0, 200) || 'Đề nhập từ file', template: result.template === 'QUIZ' ? playAs : result.template, data: result.template === 'QUIZ' && playAs !== 'QUIZ' ? { ...result.data, secondsPerItem: 12 } : result.data, maxAttempts: 1, showAnswers: true });
      toast.success(`Đã tạo trò chơi với ${items.length} câu. Thầy kiểm tra lại đáp án rồi giao cho lớp.`);
      close();
      router.push(`/teacher/games/${g.id}?tab=content`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tạo được trò chơi');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      size="lg"
      title="Nhập đề từ file"
      description="Tải lên đề trắc nghiệm (Word .docx hoặc .txt) — hệ thống tự tách câu hỏi, phương án và đáp án để tạo bài làm trực tuyến."
      footer={
        result ? (
          <>
            <Button variant="ghost" onClick={reset}>
              Chọn file khác
            </Button>
            <Button onClick={save} loading={create.isPending} disabled={items.length === 0}>
              Tạo bài ({items.length} câu)
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={close}>
            Đóng
          </Button>
        )
      }
    >
      {!result ? (
        <div className="space-y-4">
          <div role="tablist" className="inline-flex rounded-sm border border-ivory-300 p-0.5 text-[13px]">
            {(['file', 'paste'] as const).map((m) => (
              <button
                key={m}
                role="tab"
                type="button"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cn('rounded-[3px] px-3 py-1.5 font-medium', mode === m ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:text-ink')}
              >
                {m === 'file' ? 'Tải file' : 'Dán nội dung'}
              </button>
            ))}
          </div>

          {mode === 'file' ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) void readFile(f);
              }}
              className={cn(
                'grid w-full place-items-center gap-2 rounded-sm border-2 border-dashed px-4 py-10 text-center transition-colors',
                drag ? 'border-sky-600 bg-sky-100' : 'border-ivory-300 bg-ivory-50 hover:border-navy-300',
              )}
            >
              {importFile.isPending ? (
                <span className="text-sm text-muted">Đang đọc {fileName}…</span>
              ) : (
                <>
                  <FileUp aria-hidden className="size-9 text-sky-600" />
                  <span className="font-medium">Bấm để chọn file hoặc kéo thả vào đây</span>
                  <span className="text-[12.5px] text-muted">Word (.docx) hoặc văn bản (.txt), tối đa 10 MB</span>
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept=".docx,.txt,.doc,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void readFile(f);
                }}
              />
            </button>
          ) : (
            <div className="space-y-2">
              <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE} className="font-mono text-[13px]" />
              <div className="flex flex-wrap justify-between gap-2">
                <Button size="sm" variant="ghost" onClick={() => setText(SAMPLE)}>
                  Dùng ví dụ
                </Button>
                <Button size="sm" disabled={!text.trim()} onClick={() => accept(parseExamText(text), 'Đề dán từ văn bản')}>
                  Đọc đề
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-sm border border-ivory-300 bg-white p-3 text-[13px] leading-6 text-muted">
            <p className="flex items-center gap-1.5 font-medium text-ink">
              <FileText aria-hidden className="size-4 text-sky-600" /> Đề viết thế nào để máy đọc đúng?
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              <li>
                Mỗi câu bắt đầu bằng <b>“Câu 1:”</b> (hoặc “1.”); phương án <b>A. B. C. D.</b> mỗi dòng một phương án hoặc cùng một dòng. Đánh số tự động của Word cũng được.
              </li>
              <li>
                Đáp án đúng: dòng <b>“Đáp án: B”</b> sau câu, <b>bảng đáp án</b> cuối đề (“ĐÁP ÁN” rồi “1.B 2.C …”), hoặc <b>in đậm / gạch chân / tô màu</b> phương án đúng.
              </li>
              <li>
                Câu Đúng/Sai nhiều ý: các ý <b>a) b) c) d)</b> và đáp án “a-Đ, b-S, …”. Dòng “Giải thích:” sẽ hiện cho học sinh sau khi làm.
              </li>
              <li>Câu tự luận được bỏ qua; tối đa 60 câu mỗi bài.</li>
            </ul>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Câu nhận được" value={items.length} />
            <Stat label="Có đáp án" value={result.stats.withAnswer} />
            <Stat label="Dạng bài" value={result.template === 'QUIZ' ? 'Trắc nghiệm' : 'Đúng/Sai'} />
          </div>
          <Field label="Tên bài" required>
            {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />}
          </Field>
          {result.template === 'QUIZ' && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink">Chơi dưới dạng</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Chơi dưới dạng">
                {(['QUIZ', 'BALLOONS', 'RAIN', 'WHACK'] as const).map((t) => {
                  const Icon = TEMPLATE_ICON[t];
                  const on = playAs === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPlayAs(t)}
                      title={GAME_TEMPLATE_INFO[t].tagline}
                      className={cn('flex items-center gap-2 rounded-sm border px-2.5 py-2 text-left text-[13px] font-medium', on ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:border-navy-300')}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" /> {GAME_TEMPLATE_INFO[t].name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {result.warnings.length > 0 && (
            <ul className="space-y-1 rounded-sm border border-amber-600/30 bg-amber-100 p-3 text-[13px] text-ink">
              {result.warnings.map((w, i) => (
                <li key={i} className="flex gap-2">
                  <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <span className="min-w-0 break-words">{w}</span>
                </li>
              ))}
            </ul>
          )}
          <ol className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {items.map((it, i) => (
              <li key={i} className="rounded-sm border border-ivory-300 bg-white p-3">
                <p className="break-words text-[14px] font-medium">
                  <span className="text-subtle">Câu {i + 1}. </span>
                  {'prompt' in it ? it.prompt : it.statement}
                </p>
                {'options' in it ? (
                  <ul className="mt-1.5 grid gap-1 text-[13px] sm:grid-cols-2">
                    {it.options.map((o, k) => (
                      <li key={k} className={cn('flex min-w-0 items-start gap-1.5 rounded-sm px-2 py-1', k === it.answer ? 'bg-leaf-100 font-medium text-leaf-600' : 'text-muted')}>
                        <span className="shrink-0">{String.fromCharCode(65 + k)}.</span>
                        <span className="min-w-0 break-words">{o}</span>
                        {k === it.answer && <CheckCircle2 aria-hidden className="ml-auto size-4 shrink-0" />}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={cn('mt-1 text-[13px] font-medium', it.answer ? 'text-leaf-600' : 'text-coral-600')}>Đáp án: {it.answer ? 'Đúng' : 'Sai'}</p>
                )}
              </li>
            ))}
          </ol>
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
            <Upload aria-hidden className="size-3.5" /> Bài được lưu dạng bản nháp; thầy có thể sửa từng câu trước khi giao cho lớp.
          </p>
        </div>
      )}
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-sm border border-ivory-300 bg-white px-3 py-2">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="font-serif text-[22px] font-semibold text-navy-900">{value}</div>
    </div>
  );
}

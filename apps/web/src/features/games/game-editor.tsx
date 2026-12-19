'use client';

import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, Copy, Gauge, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { DEFAULT_GUESS_LIVES, GAME_SPEEDS, GAME_TEMPLATE_INFO, isGuessable, parseFillText, sentenceTokens, type GameData, type GameDataMap, type GameTemplate } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { BULK_HELP, emptyData, gamePrompt, isTimed, listKey, parseBulk } from './templates';

const isReflex = (t: GameTemplate) => t === 'BALLOONS' || t === 'RAIN' || t === 'WHACK' || t === 'SPOT' || t === 'SORT';
/** Trò chơi có vật thể chuyển động: chỉnh được tốc độ bay / rơi / thò lên. */
const hasSpeed = (t: GameTemplate) => t === 'BALLOONS' || t === 'RAIN' || t === 'WHACK';

type AnyItem = Record<string, unknown>;

const ITEM_LABEL: Record<GameTemplate, string> = {
  QUIZ: 'Câu hỏi',
  TRUE_FALSE: 'Nhận định',
  MATCHING: 'Cặp',
  MEMORY: 'Cặp thẻ',
  SCRAMBLE: 'Từ khóa',
  FILL_BLANK: 'Câu',
  ORDERING: 'Bài sắp xếp',
  FLASHCARDS: 'Thẻ',
  BALLOONS: 'Câu hỏi',
  RAIN: 'Câu hỏi',
  WHACK: 'Câu hỏi',
  SPOT: 'Cặp',
  TYPE_ANSWER: 'Câu hỏi',
  SORT: 'Nhóm',
  WORD_GUESS: 'Ô chữ',
  SENTENCE: 'Câu',
};

function Row({ index, label, onUp, onDown, onRemove, onCopy, children, first, last }: {
  index: number;
  label: string;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
  onCopy: () => void;
  children: ReactNode;
  first: boolean;
  last: boolean;
}) {
  const btn = 'grid size-8 place-items-center rounded-xs text-subtle hover:bg-ivory-100 hover:text-ink disabled:opacity-30';
  return (
    <li className="rounded-sm border border-ivory-300 bg-white">
      <div className="flex items-center gap-1 border-b border-ivory-200 py-1 pl-3 pr-1">
        <span className="eyebrow flex-1 !text-navy-800">
          {label} {index + 1}
        </span>
        <button type="button" className={btn} onClick={onUp} disabled={first} aria-label="Đưa lên">
          <ArrowUp aria-hidden className="size-4" />
        </button>
        <button type="button" className={btn} onClick={onDown} disabled={last} aria-label="Đưa xuống">
          <ArrowDown aria-hidden className="size-4" />
        </button>
        <button type="button" className={btn} onClick={onCopy} aria-label="Nhân bản">
          <Copy aria-hidden className="size-4" />
        </button>
        <button type="button" className={cn(btn, 'hover:bg-critical-soft hover:text-critical')} onClick={onRemove} aria-label="Xóa">
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
      <div className="space-y-3 p-3">{children}</div>
    </li>
  );
}

function ItemFields({ template, item, set, index }: { template: GameTemplate; item: AnyItem; set: (patch: AnyItem) => void; index: number }) {
  const str = (k: string) => (typeof item[k] === 'string' ? (item[k] as string) : '');
  switch (template) {
    case 'QUIZ':
    case 'BALLOONS':
    case 'RAIN':
    case 'WHACK': {
      const opts = (item.options as string[]) ?? [];
      const answer = (item.answer as number) ?? 0;
      return (
        <>
          <Textarea aria-label={`Nội dung câu hỏi ${index + 1}`} rows={2} value={str('prompt')} onChange={(e) => set({ prompt: e.target.value })} placeholder="Nội dung câu hỏi" className="min-h-0" />
          <div className="grid gap-2 sm:grid-cols-2">
            {opts.map((o, k) => (
              <div key={k} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`ans-${index}`}
                  checked={answer === k}
                  onChange={() => set({ answer: k })}
                  className="size-4 shrink-0 accent-positive"
                  aria-label={`Phương án ${String.fromCharCode(65 + k)} là đáp án đúng`}
                />
                <Input
                  aria-label={`Phương án ${String.fromCharCode(65 + k)}`}
                  value={o}
                  onChange={(e) => set({ options: opts.map((x, j) => (j === k ? e.target.value : x)) })}
                  placeholder={`Phương án ${String.fromCharCode(65 + k)}`}
                  className={cn('h-9', answer === k && 'border-positive bg-positive-soft/40')}
                />
                {opts.length > 2 && (
                  <button
                    type="button"
                    onClick={() => set({ options: opts.filter((_, j) => j !== k), answer: answer === k ? 0 : answer > k ? answer - 1 : answer })}
                    className="grid size-8 shrink-0 place-items-center text-subtle hover:text-critical"
                    aria-label="Xóa phương án"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {opts.length < 6 && (
              <Button variant="link" size="sm" onClick={() => set({ options: [...opts, ''] })}>
                + Thêm phương án
              </Button>
            )}
            <span className="text-[12px] text-subtle">Chọn nút tròn ở đáp án đúng</span>
          </div>
          <Input aria-label="Giải thích" value={str('explain')} onChange={(e) => set({ explain: e.target.value || undefined })} placeholder="Giải thích (không bắt buộc) — hiện sau khi trả lời" className="h-9" />
        </>
      );
    }
    case 'TRUE_FALSE':
      return (
        <>
          <Textarea aria-label="Nhận định" rows={2} value={str('statement')} onChange={(e) => set({ statement: e.target.value })} placeholder="Nhận định để học sinh phán đoán" className="min-h-0" />
          <div className="flex flex-wrap items-center gap-2">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                onClick={() => set({ answer: v })}
                className={cn(
                  'h-9 rounded-xs border px-4 text-sm font-medium',
                  item.answer === v ? (v ? 'border-positive bg-positive text-white' : 'border-critical bg-critical text-white') : 'border-ivory-300 bg-white text-muted',
                )}
              >
                {v ? 'Đúng' : 'Sai'}
              </button>
            ))}
            <Input aria-label="Giải thích" value={str('explain')} onChange={(e) => set({ explain: e.target.value || undefined })} placeholder="Giải thích (không bắt buộc)" className="h-9 min-w-0 flex-1" />
          </div>
        </>
      );
    case 'MATCHING':
    case 'MEMORY':
    case 'SPOT':
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Vế trái" value={str('left')} onChange={(e) => set({ left: e.target.value })} placeholder={template === 'MEMORY' ? 'Thẻ A' : template === 'SPOT' ? 'Từ / khái niệm (hiện để học sinh đi tìm)' : 'Vế trái (thuật ngữ)'} className="h-9" />
          <Input aria-label="Vế phải" value={str('right')} onChange={(e) => set({ right: e.target.value })} placeholder={template === 'MEMORY' ? 'Thẻ B (cặp với A)' : template === 'SPOT' ? 'Thẻ cần tìm (ngắn gọn)' : 'Vế phải (ý nghĩa)'} className="h-9" />
        </div>
      );
    case 'TYPE_ANSWER': {
      const [main = '', ...alts] = str('answer').split('|');
      const compose = (m: string, a: string) => [m, ...a.split('|')].map((x) => x.trim()).filter(Boolean).join('|');
      return (
        <>
          <Textarea aria-label={`Nội dung câu hỏi ${index + 1}`} rows={2} value={str('prompt')} onChange={(e) => set({ prompt: e.target.value })} placeholder="Câu hỏi — học sinh tự gõ câu trả lời ngắn" className="min-h-0" />
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <Input
              aria-label="Đáp án đúng"
              value={main}
              onChange={(e) => set({ answer: [e.target.value, ...alts].join('|') })}
              onBlur={() => set({ answer: compose(main, alts.join('|')) })}
              placeholder="Đáp án đúng"
              className="h-9 border-positive/60 bg-positive-soft/30 font-medium"
            />
            <Input
              aria-label="Cách viết khác được chấp nhận"
              value={alts.join('|')}
              onChange={(e) => set({ answer: [main, e.target.value].join('|') })}
              onBlur={() => set({ answer: compose(main, alts.join('|')) })}
              placeholder="Cách viết khác (ngăn bằng |), VD: keyboard|ban phim"
              className="h-9"
            />
          </div>
          <Input aria-label="Giải thích" value={str('explain')} onChange={(e) => set({ explain: e.target.value || undefined })} placeholder="Giải thích (không bắt buộc) — hiện sau khi trả lời" className="h-9" />
        </>
      );
    }
    case 'SORT': {
      const items = (item.items as string[]) ?? [];
      const filled = items.filter((x) => x.trim()).length;
      return (
        <>
          <Input aria-label={`Tên nhóm ${index + 1}`} value={str('name')} onChange={(e) => set({ name: e.target.value })} placeholder="Tên nhóm, VD: Thiết bị vào" maxLength={60} className="h-9 font-semibold" />
          <Textarea
            aria-label={`Các thẻ của nhóm ${index + 1}`}
            rows={Math.min(8, Math.max(3, items.length + 1))}
            value={items.join('\n')}
            onChange={(e) => set({ items: e.target.value.split('\n') })}
            onBlur={() => set({ items: items.map((x) => x.trim()).filter(Boolean) })}
            placeholder={'Mỗi dòng một thẻ thuộc nhóm này\nVD: Bàn phím\nChuột'}
            className="min-h-0"
          />
          <p className="text-[12px] text-subtle">{filled} thẻ · thẻ của mọi nhóm sẽ được trộn lẫn khi chơi</p>
        </>
      );
    }
    case 'WORD_GUESS': {
      const n = [...str('answer')].filter(isGuessable).length;
      return (
        <>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Input aria-label="Từ cần đoán" value={str('answer')} onChange={(e) => set({ answer: e.target.value })} placeholder="Từ cần đoán, VD: Bàn phím" maxLength={40} className="h-9 font-semibold tracking-wide" />
            <Input aria-label="Gợi ý" value={str('hint')} onChange={(e) => set({ hint: e.target.value })} placeholder="Gợi ý cho học sinh" className="h-9" />
          </div>
          <p className={cn('text-[12px]', n >= 2 ? 'text-subtle' : 'text-warning')}>{n >= 2 ? `${n} ô chữ cần lật · dấu cách, gạch nối hiện sẵn · không cần gõ dấu` : 'Cần ít nhất 2 chữ cái'}</p>
        </>
      );
    }
    case 'SENTENCE': {
      const tokens = sentenceTokens(str('sentence'));
      return (
        <>
          <Input aria-label="Gợi ý" value={str('prompt')} onChange={(e) => set({ prompt: e.target.value })} placeholder="Gợi ý (không bắt buộc): nghĩa tiếng Việt, yêu cầu…" className="h-9" />
          <Textarea aria-label="Câu đúng" rows={2} value={str('sentence')} onChange={(e) => set({ sentence: e.target.value })} placeholder="Câu đúng, VD: I am learning to code.  (mảnh nhiều chữ: ngăn bằng / )" className="min-h-0" />
          {tokens.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-subtle">{tokens.length} mảnh:</span>
              {tokens.map((tk, k) => (
                <span key={k} className="rounded-xs border border-rose-600/30 bg-rose-100 px-1.5 py-0.5 text-[12.5px] font-medium text-navy-900">
                  {tk}
                </span>
              ))}
            </div>
          )}
        </>
      );
    }
    case 'SCRAMBLE':
      return (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Input aria-label="Từ khóa" value={str('word')} onChange={(e) => set({ word: e.target.value.toLocaleUpperCase('vi') })} placeholder="TỪ KHÓA" maxLength={40} className="h-9 font-semibold tracking-wider" />
          <Input aria-label="Gợi ý" value={str('hint')} onChange={(e) => set({ hint: e.target.value })} placeholder="Gợi ý cho học sinh" className="h-9" />
        </div>
      );
    case 'FILL_BLANK': {
      const n = parseFillText(str('text')).blanks.length;
      return (
        <>
          <Textarea aria-label="Câu điền khuyết" rows={2} value={str('text')} onChange={(e) => set({ text: e.target.value })} placeholder="VD: Đơn vị nhỏ nhất của thông tin là [bit]." className="min-h-0" />
          <p className={cn('text-[12px]', n ? 'text-positive' : 'text-warning')}>{n ? `${n} chỗ trống` : 'Đặt từ cần điền trong [ngoặc vuông]'}</p>
        </>
      );
    }
    case 'ORDERING': {
      const steps = (item.steps as string[]) ?? [];
      return (
        <>
          <Input aria-label="Yêu cầu" value={str('prompt')} onChange={(e) => set({ prompt: e.target.value })} placeholder="Yêu cầu, VD: Sắp xếp các bước khởi động máy tính" className="h-9" />
          <ol className="space-y-1.5">
            {steps.map((s, k) => (
              <li key={k} className="flex items-center gap-2">
                <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-coral-100 text-[12px] font-bold text-coral-600">{k + 1}</span>
                <Input aria-label={`Bước ${k + 1}`} value={s} onChange={(e) => set({ steps: steps.map((x, j) => (j === k ? e.target.value : x)) })} placeholder={`Bước ${k + 1}`} className="h-9" />
                {steps.length > 2 && (
                  <button type="button" onClick={() => set({ steps: steps.filter((_, j) => j !== k) })} className="grid size-8 shrink-0 place-items-center text-subtle hover:text-critical" aria-label="Xóa bước">
                    <X aria-hidden className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {steps.length < 12 && (
              <Button variant="link" size="sm" onClick={() => set({ steps: [...steps, ''] })}>
                + Thêm bước
              </Button>
            )}
            <span className="text-[12px] text-subtle">Nhập theo ĐÚNG thứ tự — hệ thống tự xáo trộn khi chơi</span>
          </div>
        </>
      );
    }
    case 'FLASHCARDS':
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <Textarea aria-label="Mặt trước" rows={2} value={str('front')} onChange={(e) => set({ front: e.target.value })} placeholder="Mặt trước: câu hỏi / thuật ngữ" className="min-h-0" />
          <Textarea aria-label="Mặt sau" rows={2} value={str('back')} onChange={(e) => set({ back: e.target.value })} placeholder="Mặt sau: đáp án / giải thích" className="min-h-0" />
        </div>
      );
  }
}

export function GameEditor({ template, value, onChange }: { template: GameTemplate; value: GameData; onChange: (v: GameData) => void }) {
  const key = listKey(template);
  const items = ((value as unknown as Record<string, AnyItem[]>)[key] ?? []) as AnyItem[];
  const setItems = (next: AnyItem[]) => onChange({ ...value, [key]: next } as GameData);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulk, setBulk] = useState('');
  const blank = () => ((emptyData(template) as unknown as Record<string, AnyItem[]>)[key][0]);
  const timed = isTimed(template);
  const [aiOpen, setAiOpen] = useState(false);
  const secs = (value as GameDataMap['QUIZ']).secondsPerItem ?? 0;
  const base = isReflex(template) ? [5, 8, 10, 12, 15, 20, 25, 30, 45, 60] : template === 'TYPE_ANSWER' ? [8, 10, 15, 20, 30, 45, 60, 90, 120] : template === 'WORD_GUESS' ? [30, 45, 60, 90, 120, 180] : template === 'SENTENCE' ? [10, 15, 20, 30, 45, 60, 90, 120] : [0, 10, 15, 20, 30, 45, 60, 90, 120];
  const timeChoices = base.includes(secs) ? base : [...base, secs].sort((a, b) => (a || 1e9) - (b || 1e9));
  const speed = Number((value as GameDataMap['BALLOONS']).speed ?? 1);
  const speedChoices: { value: number; label: string }[] = GAME_SPEEDS.some((s) => s.value === speed) ? [...GAME_SPEEDS] : [...GAME_SPEEDS, { value: speed, label: `×${speed}` }];

  const applyBulk = (mode: 'append' | 'replace') => {
    const parsed = parseBulk(template, bulk) as AnyItem[];
    if (!parsed.length) return;
    const keep = items.filter((it) => Object.values(it).some((v) => (typeof v === 'string' ? v.trim() : Array.isArray(v) ? v.some((x) => String(x).trim()) : false)));
    setItems(mode === 'append' ? [...keep, ...parsed] : parsed);
    setBulk('');
    setBulkOpen(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-muted">
          <b className="tabular text-ink">{items.length}</b> {ITEM_LABEL[template].toLowerCase()}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setAiOpen(true)} className="border-grape-600/40 text-grape-600">
            <Sparkles aria-hidden className="size-3.5" /> Prompt cho AI soạn
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setBulkOpen(true)}>
            <ClipboardPaste aria-hidden className="size-3.5" /> Dán nhanh nhiều mục
          </Button>
        </span>
      </div>

      {(timed || hasSpeed(template)) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-sm border border-ivory-300 bg-ivory-50 px-3 py-2">
          {timed && (
            <label className="flex items-center gap-2 text-[13px] text-muted">
              Thời gian mỗi {template === 'SORT' ? 'thẻ' : template === 'WORD_GUESS' ? 'ô chữ' : 'câu'}
              <Select aria-label="Thời gian mỗi câu" value={secs} onChange={(e) => onChange({ ...value, secondsPerItem: Number(e.target.value) } as GameData)} className="h-8 w-36">
                {timeChoices.map((s) => (
                  <option key={s} value={s}>
                    {s ? `${s} giây` : 'Không giới hạn'}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {hasSpeed(template) && (
            <label className="flex items-center gap-2 text-[13px] text-muted">
              <Gauge aria-hidden className="size-4 text-coral-600" />
              Tốc độ {template === 'BALLOONS' ? 'bóng bay' : template === 'RAIN' ? 'rơi' : 'thò lên / lặn xuống'}
              <Select
                aria-label="Tốc độ trò chơi"
                value={speed}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  const next = { ...value } as Record<string, unknown>;
                  if (v === 1) delete next.speed;
                  else next.speed = v;
                  onChange(next as unknown as GameData);
                }}
                className="h-8 w-36"
              >
                {speedChoices.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {template === 'WORD_GUESS' && (
            <label className="flex items-center gap-2 text-[13px] text-muted">
              Số mạng (lần đoán sai tối đa)
              <Select
                aria-label="Số mạng"
                value={(value as GameDataMap['WORD_GUESS']).lives ?? DEFAULT_GUESS_LIVES}
                onChange={(e) => onChange({ ...value, lives: Number(e.target.value) } as GameData)}
                className="h-8 w-24"
              >
                {[2, 3, 4, 5, 6, 7, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {template === 'TYPE_ANSWER' && (
            <label className="flex items-center gap-2 text-[13px] text-ink">
              <input
                type="checkbox"
                className="size-4 accent-teal-600"
                checked={!!(value as GameDataMap['TYPE_ANSWER']).ignoreAccents}
                onChange={(e) => onChange({ ...value, ignoreAccents: e.target.checked } as GameData)}
              />
              Chấp nhận gõ không dấu <span className="text-muted">(“ban phim” = “bàn phím”)</span>
            </label>
          )}
          {timed && <span className="text-[12px] text-subtle">Thời gian ngắn + tốc độ nhanh = khó hơn. Lớp nhỏ nên để chậm.</span>}
        </div>
      )}

      <ol className="space-y-3">
        {items.map((it, i) => (
          <Row
            key={i}
            index={i}
            label={ITEM_LABEL[template]}
            first={i === 0}
            last={i === items.length - 1}
            onUp={() => setItems(items.map((x, j) => (j === i - 1 ? items[i] : j === i ? items[i - 1] : x)))}
            onDown={() => setItems(items.map((x, j) => (j === i + 1 ? items[i] : j === i ? items[i + 1] : x)))}
            onCopy={() => setItems([...items.slice(0, i + 1), structuredClone(it), ...items.slice(i + 1)])}
            onRemove={() => setItems(items.filter((_, j) => j !== i))}
          >
            <ItemFields template={template} item={it} index={i} set={(patch) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)))} />
          </Row>
        ))}
      </ol>
      <Button variant="secondary" onClick={() => setItems([...items, blank()])} className="w-full border-dashed">
        <Plus aria-hidden className="size-4" /> Thêm {ITEM_LABEL[template].toLowerCase()}
      </Button>

      <Dialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Dán nhanh nhiều mục"
        description={BULK_HELP[template].hint}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => applyBulk('replace')} disabled={!bulk.trim()}>
              Thay thế toàn bộ
            </Button>
            <Button onClick={() => applyBulk('append')} disabled={!bulk.trim()}>
              Thêm vào cuối
            </Button>
          </>
        }
      >
        <Textarea aria-label="Nội dung dán" rows={12} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={BULK_HELP[template].example} className="font-mono text-[13px]" />
        <p className="mt-2 text-[12px] text-subtle">Mẹo: soạn trong Word/Excel, hoặc dán nguyên câu trả lời của AI vào đây. Mục nhận được: {bulk.trim() ? parseBulk(template, bulk).length : 0}.</p>
      </Dialog>

      <AiPromptDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        template={template}
        onPaste={() => {
          setAiOpen(false);
          setBulkOpen(true);
        }}
      />
    </div>
  );
}

const LEVELS = ['Hỗn hợp: nhận biết, thông hiểu, vận dụng', 'Nhận biết (dễ, học thuộc)', 'Thông hiểu (trung bình)', 'Vận dụng (khó hơn)'];

/** Tạo prompt để thầy cô nhờ AI (ChatGPT, Gemini, Claude…) soạn nội dung đúng định dạng "Dán nhanh". */
function AiPromptDialog({ open, onClose, template, onPaste }: { open: boolean; onClose: () => void; template: GameTemplate; onPaste: () => void }) {
  const [topic, setTopic] = useState('');
  const [grade, setGrade] = useState('');
  const [count, setCount] = useState(10);
  const [level, setLevel] = useState(LEVELS[0]);
  const info = GAME_TEMPLATE_INFO[template];
  const prompt = gamePrompt(template, info, { topic, grade, count, level });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success('Đã chép prompt — dán vào ChatGPT / Gemini / Claude, rồi chép kết quả về “Dán nhanh”.');
    } catch {
      toast.error('Trình duyệt không cho chép tự động — hãy bôi đen khung prompt rồi Ctrl + C.');
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Prompt cho AI soạn “${info.name}”`}
      description="Điền chủ đề, chép prompt sang công cụ AI bất kỳ. AI trả về nội dung đúng định dạng — chép lại và dán vào “Dán nhanh”."
      footer={
        <>
          <Button variant="secondary" onClick={onPaste}>
            <ClipboardPaste aria-hidden className="size-4" /> Dán kết quả AI
          </Button>
          <Button onClick={copy} disabled={!topic.trim()}>
            <Copy aria-hidden className="size-4" /> Chép prompt
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <label className="space-y-1 text-[13px] font-medium">
            Chủ đề / bài học <span className="text-critical">*</span>
            <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="VD: Bài 3 — Thông tin trong máy tính (Tin học 6)" className="h-9 font-normal" autoFocus />
          </label>
          <label className="space-y-1 text-[13px] font-medium">
            Lớp / đối tượng
            <Input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="VD: lớp 6" className="h-9 font-normal" />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <label className="space-y-1 text-[13px] font-medium">
            Số lượng
            <Select value={count} onChange={(e) => setCount(Number(e.target.value))} className="h-9 font-normal">
              {[5, 8, 10, 12, 15, 20, 25, 30].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <label className="space-y-1 text-[13px] font-medium">
            Mức độ
            <Select value={level} onChange={(e) => setLevel(e.target.value)} className="h-9 font-normal">
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <Textarea aria-label="Prompt" readOnly rows={12} value={prompt} onFocus={(e) => e.currentTarget.select()} className="bg-ivory-50 font-mono text-[12.5px]" />
        <p className="text-[12px] text-subtle">Nhớ đọc lại nội dung AI soạn trước khi giao cho học sinh — AI đôi khi sai kiến thức.</p>
      </div>
    </Dialog>
  );
}

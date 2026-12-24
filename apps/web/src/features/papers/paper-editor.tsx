'use client';

import { type ClipboardEvent, type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, BetweenHorizontalStart, Bold, Italic, type LucideIcon, Redo2, TableRowsSplit, Underline, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { PAPER_CSS } from './paper-model';

const EDIT_CSS = `
.paper-edit { outline: none; }
.paper-edit [data-v] > span { border-radius: 2px; background: #e8f1fd; box-shadow: 0 0 0 2px #e8f1fd; cursor: text; outline: none; }
.paper-edit [data-v] > span:hover { background: #d3e5fb; box-shadow: 0 0 0 2px #d3e5fb; }
.paper-edit [data-v] > span:focus { background: #fff; box-shadow: 0 0 0 2px #2f6fd0; }
.paper-edit [data-v] > span:empty::before { content: attr(data-ph); color: #5f7fae; font-style: italic; font-weight: normal; text-transform: none; }
.paper-edit [data-s] { border-bottom: 1px dotted #8a94a6; cursor: help; }
`;

const PAGE_W = 794;

/** Ô thông tin chung đang chứa con trỏ (trình duyệt coi cả tờ giấy là một vùng gõ nên không dựa vào activeElement) */
function cell(): HTMLElement | null {
  const n = window.getSelection()?.anchorNode;
  const el = n instanceof HTMLElement ? n : (n?.parentElement ?? null);
  return el?.closest<HTMLElement>('.paper-edit [data-v] > span') ?? null;
}

/** Thêm hoặc bớt dòng của bảng ghi tay. Bảng danh sách học sinh thì tự sinh, không sửa dòng. */
function tableRow(cmd: 'addRow' | 'dropRow') {
  const n = window.getSelection()?.anchorNode;
  const el = n instanceof HTMLElement ? n : n?.parentElement;
  const root = el?.closest<HTMLElement>('.paper-edit');
  const tr = el?.closest('tr');
  if (!root || !tr || tr.closest('[data-b]')) {
    toast.info('Bấm vào một dòng trong bảng ghi tay trước. Bảng danh sách học sinh đổi theo các em được chọn.');
    return;
  }
  const body = tr.closest('table')?.tBodies[0];
  if (!body) return;
  if (cmd === 'addRow') {
    const row = document.createElement('tr');
    row.innerHTML = '<td></td>'.repeat(tr.cells.length);
    if (tr.parentElement === body) tr.after(row);
    else body.prepend(row);
    window.getSelection()?.collapse(row.cells[0], 0);
  } else {
    if (tr.parentElement !== body || body.rows.length < 2) return;
    const next = (tr.nextElementSibling ?? tr.previousElementSibling) as HTMLTableRowElement;
    tr.remove();
    window.getSelection()?.collapse(next.cells[0], 0);
  }
  root.dispatchEvent(new Event('input', { bubbles: true }));
}

const TOOLS: ({ cmd: string; label: string; icon: LucideIcon } | null)[] = [
  { cmd: 'undo', label: 'Hoàn tác', icon: Undo2 },
  { cmd: 'redo', label: 'Làm lại', icon: Redo2 },
  null,
  { cmd: 'bold', label: 'In đậm', icon: Bold },
  { cmd: 'italic', label: 'In nghiêng', icon: Italic },
  { cmd: 'underline', label: 'Gạch chân', icon: Underline },
  null,
  { cmd: 'justifyLeft', label: 'Căn trái', icon: AlignLeft },
  { cmd: 'justifyCenter', label: 'Căn giữa', icon: AlignCenter },
  { cmd: 'justifyRight', label: 'Căn phải', icon: AlignRight },
  { cmd: 'justifyFull', label: 'Căn đều', icon: AlignJustify },
  null,
  { cmd: 'addRow', label: 'Thêm dòng vào bảng', icon: BetweenHorizontalStart },
  { cmd: 'dropRow', label: 'Xóa dòng trong bảng', icon: TableRowsSplit },
];

/** Hoàn tác, làm lại đi theo lịch sử của trang, để còn dùng được sau khi rời tờ giấy. */
export function PaperTools({ onUndo, onRedo, canUndo, canRedo }: { onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean }) {
  return (
    <div role="toolbar" aria-label="Định dạng chữ" className="flex flex-wrap items-center gap-0.5">
      {TOOLS.map((t, i) =>
        t ? (
          <button
            key={t.cmd}
            type="button"
            title={t.label}
            aria-label={t.label}
            disabled={(t.cmd === 'undo' && !canUndo) || (t.cmd === 'redo' && !canRedo)}
            // Giữ nguyên chỗ đang bôi đen trên giấy
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (t.cmd === 'undo') onUndo();
              else if (t.cmd === 'redo') onRedo();
              else if (t.cmd === 'addRow' || t.cmd === 'dropRow') tableRow(t.cmd);
              else document.execCommand(t.cmd);
            }}
            className="grid size-9 place-items-center rounded-xs text-ink hover:bg-ivory-100 disabled:opacity-35"
          >
            <t.icon aria-hidden className="size-4" />
          </button>
        ) : (
          <span key={i} aria-hidden className="mx-1 h-5 w-px bg-ivory-300" />
        ),
      )}
    </div>
  );
}

/**
 * Tờ giấy sửa trực tiếp. Trong lúc gõ thì không dựng lại nội dung (con trỏ sẽ nhảy), rời ra mới đồng bộ.
 * `version` đổi = bắt buộc dựng lại (hoàn tác, về mẫu gốc).
 */
export function PaperEditor({ html, version, size, perSheet, pages, onEdit, onStart }: { html: string; version: number; size: number; perSheet: number; pages: number; onEdit: (root: HTMLElement) => void; onStart: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [focused, setFocused] = useState(false);
  const shown = useRef({ html: '', version: -1 });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const s = getComputedStyle(el);
      setZoom(Math.min(1, Math.max(0.62, (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / PAGE_W)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || (focused && shown.current.version === version)) return;
    if (el.innerHTML !== html) el.innerHTML = html;
    shown.current = { html, version };
  }, [html, version, focused]);

  const onKeyDown = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const at = cell();
    // Ô thông tin chung chỉ một dòng; chọn tất cả thì chỉ chọn trong ô, không chọn cả tờ giấy
    if (e.key === 'Enter' && at) e.preventDefault();
    else if (mod && /^a$/i.test(e.key) && at) {
      e.preventDefault();
      window.getSelection()?.selectAllChildren(at);
    } else if (mod && /^[pP]$/.test(e.key)) e.preventDefault();
  };
  const onPaste = (e: ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    const single = !!cell();
    document.execCommand('insertText', false, single ? text.replace(/\s+/g, ' ') : text);
  };

  return (
    <div ref={wrap} className="overflow-x-auto rounded-md border border-ivory-300 bg-ivory-200/60 p-0 sm:p-3">
      <style>{PAPER_CSS + EDIT_CSS}</style>
      <div className="mx-auto bg-white shadow-paper" style={{ width: PAGE_W, zoom, padding: '53px 53px 53px 68px', minHeight: perSheet > 1 ? Math.round(1123 / perSheet) : 1123 * pages }}>
        <div
          ref={ref}
          role="textbox"
          aria-multiline
          aria-label="Nội dung tờ giấy, bấm vào chữ để sửa"
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          className={cn('paper paper-edit')}
          style={{ fontSize: `${size}pt` }}
          onFocus={() => {
            if (!focused) {
              document.execCommand('defaultParagraphSeparator', false, 'p');
              onStart();
            }
            setFocused(true);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
          }}
          onInput={(e) => {
            // Cùng một thông tin ở nhiều chỗ (tên trường ở đầu giấy và trong câu): chép theo chỗ đang gõ
            const now = cell();
            const k = now?.parentElement?.dataset.v;
            if (now && k) e.currentTarget.querySelectorAll<HTMLElement>(`[data-v="${k}"] > span`).forEach((x) => x !== now && (x.textContent = now.textContent));
            onEdit(e.currentTarget);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onDrop={(e) => e.preventDefault()}
        />
      </div>
    </div>
  );
}

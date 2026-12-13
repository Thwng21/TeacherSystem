import { Fragment, type ReactNode } from 'react';

/**
 * Trình hiển thị Markdown tối giản cho câu trả lời AI.
 * Dựng phần tử React trực tiếp (không dùng innerHTML) → không thể chèn mã HTML/JS.
 * Hỗ trợ: tiêu đề, đoạn, **đậm**, *nghiêng*, `mã`, khối ```mã```, danh sách, trích dẫn, bảng, đường kẻ.
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('`')) out.push(<code key={k} className="rounded-[3px] bg-ivory-100 px-1 py-px font-mono text-[0.9em] text-navy-800">{t.slice(1, -1)}</code>);
    else if (t.startsWith('**') || t.startsWith('__')) out.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else out.push(<em key={k}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${k++}`;
    if (/^\s*```/.test(line)) {
      const lang = line.trim().slice(3).trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
      i++;
      blocks.push(
        <div key={key} className="my-2 overflow-hidden rounded-sm border border-chalk-800 bg-chalk-900">
          {lang && <div className="border-b border-chalk-800 px-3 py-1 text-[11px] uppercase tracking-wide text-chalk-100/60">{lang}</div>}
          <pre className="overflow-x-auto px-3 py-2 font-mono text-[12.5px] leading-5 text-chalk-100">
            <code>{code.join('\n')}</code>
          </pre>
        </div>,
      );
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const cls = level <= 2 ? 'mt-3 mb-1 font-serif text-[17px] font-semibold text-navy-900' : 'mt-2.5 mb-1 text-[14.5px] font-semibold text-navy-900';
      blocks.push(
        <p key={key} className={cls} role="heading" aria-level={Math.min(level + 1, 6)}>
          {inline(h[2], key)}
        </p>,
      );
      i++;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push(<hr key={key} className="my-3 border-ivory-300" />);
      i++;
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={key} className="my-2 overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} className="border border-ivory-300 bg-ivory-100 px-2 py-1 text-left font-semibold">
                    {inline(c, `${key}h${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j} className="border border-ivory-300 px-2 py-1 align-top">
                      {inline(c, `${key}r${ri}c${j}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line);
      const items: { text: string; indent: number }[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        const indent = lines[i].match(/^\s*/)![0].length;
        items.push({ text: lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''), indent });
        i++;
        // dòng tiếp nối (thụt lề, không phải mục mới)
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) items[items.length - 1].text += ` ${lines[i++].trim()}`;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(
        <List key={key} className={`my-1.5 space-y-0.5 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>
          {items.map((it, j) => (
            <li key={j} style={it.indent >= 2 ? { marginLeft: Math.min(it.indent, 8) * 6 } : undefined}>
              {inline(it.text, `${key}-${j}`)}
            </li>
          ))}
        </List>,
      );
      continue;
    }
    if (/^\s*>/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      blocks.push(
        <blockquote key={key} className="my-2 border-l-4 border-sun-500 bg-sun-100/40 px-3 py-1.5 text-muted">
          {q.map((l, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {inline(l, `${key}-${j}`)}
            </Fragment>
          ))}
        </blockquote>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(```|#{1,6}\s|[-*+]\s|\d+[.)]\s|>)/.test(lines[i]) && !isTableRow(lines[i])) para.push(lines[i++]);
    if (!para.length) para.push(lines[i++]);
    blocks.push(
      <p key={key} className="my-1.5">
        {para.map((l, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(l, `${key}-${j}`)}
          </Fragment>
        ))}
      </p>,
    );
  }
  return <div className="break-words text-[14px] leading-6 text-ink">{blocks}</div>;
}

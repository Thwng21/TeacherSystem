/**
 * Phiếu tô HSK (答题卡) như phiếu của kỳ thi HSK thật:
 * tiêu đề "新汉语水平考试 HSK（二级）答题卡", khung thông tin thí sinh – điểm thi có lưới số [0]–[9],
 * các phần 一、听力 / 二、阅读 / 三、书写 với ô [A] [B] [C]… hoặc [√] [×] xếp từng cụm 5 câu, 4 cụm một hàng,
 * phần viết có dòng kẻ / ô chữ (稿纸), vạch định vị ở lề phải.
 * Chỉ dùng style nội tuyến + bảng để in trình duyệt và mở bằng Word giống nhau.
 */
import type { CSSProperties, ReactNode } from 'react';
import { questionNumbers, type AssessmentQuestion, type PaperLayout } from '@teacheros/shared';

const BLACK = '#000';
const GREY = '#d9d9d9';
const T = { width: '100%', borderCollapse: 'collapse' } as CSSProperties;
const MONO: CSSProperties = { fontFamily: 'Arial, "Microsoft YaHei", "SimHei", sans-serif', whiteSpace: 'nowrap' };
const LETTER = (i: number) => String.fromCharCode(65 + i);

/** Nhãn ô tô của một câu: [√] [×] cho câu đúng/sai, còn lại [A] [B] [C]… */
export function bubbleLabels(q: AssessmentQuestion): string[] | null {
  if (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') {
    if (q.options.length === 2 && q.options.every((o) => /^[√×✓✗xX]$/.test(o.trim()))) return ['√', '×'];
    return q.options.map((_, i) => LETTER(i));
  }
  if (q.type === 'TRUE_FALSE') return ['√', '×'];
  return null;
}

/** "一、听力（Nghe hiểu）" → "一、听力" như trên phiếu thật */
const sectionName = (s: string) => s.replace(/[（(][^）)]*[）)]\s*$/, '').trim();

/** Cấp HSK lấy từ tên đề: "汉语水平考试 HSK（二级）" → "HSK（二级）" */
function cardTitle(layout: PaperLayout) {
  const m = /HSK\s*[（(]\s*([一二三四五六七八九]+)\s*级\s*[）)]/.exec(layout.examName) ?? /HSK\s*([1-9])/.exec(`${layout.examName} ${layout.subject}`);
  if (!m) return `${layout.examName || '汉语水平考试'} 答题卡`;
  const lv = /\d/.test(m[1]) ? ['一', '二', '三', '四', '五', '六', '七', '八', '九'][Number(m[1]) - 1] : m[1];
  return `新汉语水平考试 HSK（${lv}级）答题卡`;
}

function DigitRows({ label, rows, note }: { label: string; rows: number; note?: string }) {
  return (
    <table style={{ ...T, marginTop: '3pt' }}>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>
            {r === 0 && (
              <td rowSpan={rows} style={{ width: '17%', border: `1px solid ${BLACK}`, textAlign: 'center', verticalAlign: 'middle', fontWeight: 'bold', fontSize: '8.5pt', padding: '1pt' }}>
                {label}
                {note && <div style={{ fontWeight: 'normal', fontSize: '6.5pt' }}>{note}</div>}
              </td>
            )}
            <td style={{ ...MONO, fontSize: '6.8pt', padding: '0.6pt 3pt', borderRight: `1px solid ${BLACK}`, borderTop: r === 0 ? `1px solid ${BLACK}` : undefined, borderBottom: r === rows - 1 ? `1px solid ${BLACK}` : undefined }}>
              {Array.from({ length: 10 }, (_, d) => `[${d}]`).join(' ')}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Labeled({ hint, label, children }: { hint?: string; label: string; children?: ReactNode }) {
  return (
    <>
      {hint && <p style={{ margin: '3pt 0 1pt', fontSize: '7pt' }}>{hint}</p>}
      <table style={T}>
        <tbody>
          <tr>
            <td style={{ width: '17%', border: `1px solid ${BLACK}`, textAlign: 'center', fontWeight: 'bold', fontSize: '8.5pt', padding: '5pt 1pt' }}>{label}</td>
            <td style={{ border: `1px solid ${BLACK}`, fontSize: '8.5pt', padding: '5pt 4pt' }}>{children ?? ' '}</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

function BoxTitle({ children }: { children: ReactNode }) {
  return <p style={{ margin: '0 0 2pt', textAlign: 'center', fontSize: '8pt', fontWeight: 'bold', letterSpacing: '1pt' }}>——— {children} ———</p>;
}

/** Cụm 5 câu tô liên tiếp */
function Cluster({ items }: { items: { no: number; labels: string[] }[] }) {
  const many = Math.max(...items.map((x) => x.labels.length)) > 4;
  return (
    <>
      {items.map((x) => (
        <p key={x.no} style={{ ...MONO, margin: 0, fontSize: many ? '7.3pt' : '8.3pt', lineHeight: '13pt', height: '13pt', overflow: 'hidden' }}>
          <b>{x.no}.</b> {x.labels.map((l) => `[${l}]`).join(many ? ' ' : '  ')}
        </p>
      ))}
    </>
  );
}

/** Chỗ viết của câu tự luận: ô chữ 20 cột (稿纸); số hàng theo số chữ yêu cầu ("80字", "400字") */
function CharGrid({ q }: { q: AssessmentQuestion }) {
  const want = Number(/(\d{2,3})\s*字/.exec(`${q.prompt} ${q.intro ?? ''}`)?.[1]) || 0;
  const rows = want ? Math.min(30, Math.ceil((want * 1.15) / 20)) : 2;
  return (
    <table style={{ ...T, tableLayout: 'fixed', margin: '2pt 0 4pt' }}>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r} style={{ height: '6.6mm' }}>
            {Array.from({ length: 20 }, (_, c) => (
              <td key={c} style={{ border: '1px solid #555', height: '6.6mm', padding: 0, fontSize: '5pt', verticalAlign: 'bottom', textAlign: 'right', color: '#777' }}>
                {c === 19 && want > 0 && ((r + 1) * 20) % 100 === 0 ? (r + 1) * 20 : ' '}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Item = { q: AssessmentQuestion; no: number };

function SectionBox({ name, items }: { name: string; items: Item[] }) {
  // Các dãy liền nhau: câu tô (chia cụm 5, 4 cụm một hàng) hoặc câu viết
  const runs: { tick: boolean; items: Item[] }[] = [];
  for (const it of items) {
    const tick = !!bubbleLabels(it.q);
    const last = runs[runs.length - 1];
    if (last && last.tick === tick) last.items.push(it);
    else runs.push({ tick, items: [it] });
  }
  return (
    <table style={{ ...T, marginTop: '5pt', border: `1.5px solid ${BLACK}` }}>
      <tbody>
        <tr>
          <td style={{ background: GREY, borderBottom: `1px solid ${BLACK}`, textAlign: 'center', fontWeight: 'bold', fontSize: '11pt', padding: '2.5pt', letterSpacing: '2pt' }}>{name}</td>
        </tr>
        <tr>
          <td style={{ padding: '4pt 6pt 5pt' }}>
            {runs.map((run, ri) =>
              run.tick ? (
                <table key={ri} style={{ ...T, tableLayout: 'fixed', marginTop: ri ? '4pt' : 0 }}>
                  <tbody>
                    {chunk(chunk(run.items, 5), 4).map((row, r) => (
                      <tr key={r}>
                        {Array.from({ length: 4 }, (_, c) => (
                          <td key={c} style={{ width: '25%', verticalAlign: 'top', padding: `${r ? 6 : 0}pt 2pt 0 0` }}>
                            {row[c] && <Cluster items={row[c].map(({ q, no }) => ({ no, labels: bubbleLabels(q)! }))} />}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div key={ri} style={{ marginTop: ri ? '4pt' : 0 }}>
                  {run.items.map(({ q, no }) =>
                    q.type === 'ESSAY' ? (
                      <div key={no} style={{ pageBreakInside: 'avoid' }}>
                        <p style={{ margin: '3pt 0 0', fontSize: '9pt', fontWeight: 'bold' }}>{no}.</p>
                        <CharGrid q={q} />
                      </div>
                    ) : (
                      <table key={no} style={{ ...T, margin: '3pt 0' }}>
                        <tbody>
                          <tr style={{ height: '7.5mm' }}>
                            <td style={{ width: '7%', fontWeight: 'bold', fontSize: '9pt', verticalAlign: 'bottom', paddingBottom: '1pt' }}>{no}.</td>
                            <td style={{ borderBottom: `1px solid ${BLACK}`, height: '7.5mm' }}>&nbsp;</td>
                          </tr>
                        </tbody>
                      </table>
                    ),
                  )}
                </div>
              ),
            )}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function chunk<T>(a: T[], n: number): T[][] {
  return Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
}

export function HskAnswerCard({ questions, layout, code }: { questions: AssessmentQuestion[]; layout: PaperLayout; code: number | null }) {
  const nums = questionNumbers(questions, layout.restartNumbering, layout.startNumber);
  const sections: { name: string; items: Item[] }[] = [];
  for (const q of questions) {
    const name = sectionName(q.section ?? '') || '答题';
    const last = sections[sections.length - 1];
    const it = { q, no: nums.get(q.id) ?? 0 };
    if (last && last.name === name) last.items.push(it);
    else sections.push({ name, items: [it] });
  }
  const cell: CSSProperties = { verticalAlign: 'top', padding: '4pt 5pt', border: `1px solid ${BLACK}` };
  return (
    <div style={{ fontFamily: '"SimSun", "Songti SC", "Times New Roman", serif', color: BLACK, fontSize: '9pt', lineHeight: 1.3, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
      <table style={T}>
        <tbody>
          <tr>
            <td style={{ verticalAlign: 'top', paddingRight: '5pt' }}>
              <table style={T}>
                <tbody>
                  <tr>
                    <td style={{ width: '8%', fontSize: '15pt' }}>■</td>
                    <td style={{ textAlign: 'center', fontSize: '15pt', fontWeight: 'bold', letterSpacing: '1pt', padding: '2pt 0 6pt' }}>{cardTitle(layout)}</td>
                    <td style={{ width: '8%', fontSize: '15pt', textAlign: 'right' }}>■</td>
                  </tr>
                </tbody>
              </table>

              <table style={{ ...T, tableLayout: 'fixed' }}>
                <tbody>
                  <tr>
                    <td style={{ ...cell, width: '50%' }}>
                      <BoxTitle>请填写考生信息</BoxTitle>
                      <Labeled hint="按照考试证件上的姓名填写：" label="姓名" />
                      <Labeled hint="如果有中文姓名，请填写：" label="中文姓名" />
                      <DigitRows label="考生序号" rows={5} />
                    </td>
                    <td style={{ ...cell, borderLeft: 'none' }}>
                      <BoxTitle>请填写考点信息</BoxTitle>
                      <DigitRows label="考点代码" rows={7} />
                      <DigitRows label="国籍" rows={3} />
                      <DigitRows label="年龄" rows={2} />
                      <Labeled label="性别">
                        <span style={MONO}>男 [1]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;女 [2]</span>
                      </Labeled>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table style={{ ...T, marginTop: '4pt', border: `1px solid ${BLACK}` }}>
                <tbody>
                  <tr>
                    <td style={{ width: '12%', textAlign: 'center', fontWeight: 'bold', borderRight: `1px solid ${BLACK}`, padding: '3pt' }}>注意</td>
                    <td style={{ padding: '3pt 6pt' }}>
                      请用2B铅笔这样写：<span style={{ display: 'inline-block', width: '14pt', height: '6pt', background: BLACK, verticalAlign: 'middle' }}>&nbsp;</span>
                      {code !== null && <span style={{ float: 'right', fontWeight: 'bold' }}>试卷代码 / Mã đề: {code}</span>}
                    </td>
                  </tr>
                </tbody>
              </table>

              {sections.map((s, i) => (
                <SectionBox key={i} name={s.name} items={s.items} />
              ))}

              <table style={{ ...T, marginTop: '8pt' }}>
                <tbody>
                  <tr>
                    <td style={{ width: '8%', fontSize: '15pt' }}>■</td>
                    <td style={{ textAlign: 'center', fontSize: '12pt' }}>+</td>
                    <td style={{ textAlign: 'center', fontSize: '12pt' }}>+</td>
                    <td style={{ width: '8%' }} />
                  </tr>
                </tbody>
              </table>
            </td>
            {/* Vạch định vị ở lề phải như phiếu chấm máy */}
            <td style={{ width: '4mm', background: `repeating-linear-gradient(to bottom, ${BLACK} 0 2.4mm, transparent 2.4mm 5.2mm)` }} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

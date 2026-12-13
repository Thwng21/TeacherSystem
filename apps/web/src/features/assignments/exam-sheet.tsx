/**
 * Tờ đề kiểm tra để in / xuất Word. Chỉ dùng style nội tuyến + bảng (không dùng Tailwind/flex)
 * để cùng một HTML hiển thị đúng khi in trình duyệt và khi mở bằng Microsoft Word.
 */
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import {
  answerKeyText,
  blankText,
  examParts,
  examVersion,
  optionColumns,
  parseBlanks,
  questionImageUrl,
  type AssessmentQuestion,
  type PaperLayout,
} from '@teacheros/shared';

const L = (i: number) => String.fromCharCode(65 + i);
const pt = (n: number) => n.toLocaleString('vi-VN', { minimumFractionDigits: n % 1 ? undefined : 1, maximumFractionDigits: 2 });

const S = {
  page: (fs: number): CSSProperties => ({
    fontFamily: '"Times New Roman", Times, serif',
    fontSize: `${fs}pt`,
    lineHeight: 1.35,
    color: '#000',
    background: '#fff',
  }),
  table: { width: '100%', borderCollapse: 'collapse' } as CSSProperties,
  cell: { verticalAlign: 'top', padding: '1pt 3pt' } as CSSProperties,
  bordered: { border: '1px solid #000', padding: '3pt 5pt', verticalAlign: 'top' } as CSSProperties,
  center: { textAlign: 'center' } as CSSProperties,
  p: { margin: '0 0 3pt 0' } as CSSProperties,
  pageBreak: { pageBreakBefore: 'always', breakBefore: 'page' } as CSSProperties,
};

/** Ảnh trong đề in: cỡ theo % bề rộng vùng chữ khổ A4 (~640px), có thuộc tính width để Word hiểu đúng cỡ. */
function PrintImg({ id, pct, float }: { id: string; pct: number; float?: 'left' | 'right' }) {
  const w = Math.round(6.4 * pct);
  // display:inline-block để đè quy tắc img{display:block} của Tailwind — nhờ vậy đoạn văn chứa ảnh căn trái/giữa/phải được
  const side =
    float === 'right'
      ? { float: 'right' as const, margin: '3pt 0 4pt 10pt', display: 'block' }
      : float === 'left'
        ? { float: 'left' as const, margin: '3pt 10pt 4pt 0', display: 'block' }
        : { margin: '3pt 0', display: 'inline-block', verticalAlign: 'top' };
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={questionImageUrl(id)} alt="" width={w} {...(float ? { align: float } : {})} style={{ width: `${w}px`, maxWidth: '100%', height: 'auto', ...side }} />
  );
}

function Header({ layout, code, totalPoints }: { layout: PaperLayout; code: number | null; totalPoints: number }) {
  return (
    <table style={S.table}>
      <tbody>
        <tr>
          <td style={{ ...S.cell, ...S.center, width: '42%' }}>
            {layout.agency && <p style={{ ...S.p, textTransform: 'uppercase' }}>{layout.agency}</p>}
            <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.school || '…………………………'}</p>
            {/* Gạch ngang ngắn dưới tên trường: viền trên của một ô bảng — Word và trình duyệt vẽ giống nhau */}
            <table {...{ align: 'center' }} style={{ borderCollapse: 'collapse', width: '36%', margin: '1pt auto 0' }}>
              <tbody>
                <tr>
                  <td style={{ borderTop: '1px solid #000', padding: 0, height: '2pt', fontSize: '2pt', lineHeight: '2pt' }}>&nbsp;</td>
                </tr>
              </tbody>
            </table>
            {code !== null && (
              <table style={{ borderCollapse: 'collapse', margin: '4pt auto 0' }}>
                <tbody>
                  <tr>
                    <td style={{ ...S.bordered, fontWeight: 'bold' }}>Mã đề: {code}</td>
                  </tr>
                </tbody>
              </table>
            )}
          </td>
          <td style={{ ...S.cell, ...S.center }}>
            <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.examName}</p>
            <p style={{ ...S.p, fontWeight: 'bold' }}>
              Môn: {layout.subject}
              {layout.gradeLabel ? ` – ${layout.gradeLabel}` : ''}
            </p>
            {layout.schoolYear && <p style={S.p}>Năm học: {layout.schoolYear}</p>}
            <p style={S.p}>
              Thời gian làm bài: {layout.duration}
              {totalPoints !== 10 ? ` · Thang điểm ${totalPoints}` : ''}
            </p>
            {layout.note && <p style={{ ...S.p, fontStyle: 'italic' }}>{layout.note}</p>}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

const TH = { ...S.bordered, ...S.center, fontWeight: 'bold' } as CSSProperties;
const BUBBLE_FONT = '"Segoe UI Symbol", "Arial Unicode MS", "Times New Roman", serif';
const CIRCLED = (i: number) => String.fromCharCode(0x24b6 + i); // Ⓐ Ⓑ Ⓒ …

/** Dòng thông tin học sinh, chữ ký giám thị và khung điểm theo tuỳ chọn. */
function StudentBox({ layout, withScore = true, withProctors = true }: { layout: PaperLayout; withScore?: boolean; withProctors?: boolean }) {
  const fields = [
    layout.infoName && 'Họ và tên: ……………………………………………',
    layout.infoClass && 'Lớp: …………',
    layout.infoSbd && 'Số báo danh: …………',
    layout.infoRoom && 'Phòng thi: ………',
  ].filter(Boolean);
  const score = withScore ? layout.scoreStyle : 'none';
  return (
    <>
      {fields.length > 0 && <p style={{ ...S.p, marginTop: '8pt' }}>{fields.join('   ')}</p>}
      {withProctors && layout.showProctors && (
        <table style={{ ...S.table, marginTop: '4pt' }}>
          <tbody>
            <tr>
              <td style={{ ...TH, width: '50%' }}>Chữ ký giám thị 1</td>
              <td style={TH}>Chữ ký giám thị 2</td>
            </tr>
            <tr>
              <td style={{ ...S.bordered, height: '12mm' }} />
              <td style={S.bordered} />
            </tr>
          </tbody>
        </table>
      )}
      {score === 'score' && (
        <table style={{ borderCollapse: 'collapse', marginTop: '4pt' }}>
          <tbody>
            <tr>
              <td style={{ ...TH, width: '42mm' }}>Điểm</td>
            </tr>
            <tr>
              <td style={{ ...S.bordered, height: '16mm' }} />
            </tr>
          </tbody>
        </table>
      )}
      {score === 'scoreComment' && (
        <table style={{ ...S.table, marginTop: '4pt' }}>
          <tbody>
            <tr>
              <td style={{ ...TH, width: '28%' }}>Điểm</td>
              <td style={TH}>Lời phê của giáo viên</td>
            </tr>
            <tr>
              <td style={{ ...S.bordered, height: '20mm' }} />
              <td style={S.bordered} />
            </tr>
          </tbody>
        </table>
      )}
      {score === 'scoreWords' && (
        <table style={{ ...S.table, marginTop: '4pt' }}>
          <tbody>
            <tr>
              <td style={{ ...TH, width: '20%' }}>Điểm bằng số</td>
              <td style={{ ...TH, width: '30%' }}>Điểm bằng chữ</td>
              <td style={{ ...TH, width: '25%' }}>Chữ ký giám khảo 1</td>
              <td style={TH}>Chữ ký giám khảo 2</td>
            </tr>
            <tr>
              <td style={{ ...S.bordered, height: '16mm' }} />
              <td style={S.bordered} />
              <td style={S.bordered} />
              <td style={S.bordered} />
            </tr>
          </tbody>
        </table>
      )}
    </>
  );
}

/** Đánh số câu theo thứ tự in (phần I, II, III… liên tiếp). */
function numbered(questions: AssessmentQuestion[]) {
  let no = 0;
  return examParts(questions).map((p) => ({ ...p, items: p.questions.map((q) => ({ q, no: ++no })) }));
}

/**
 * Xếp danh sách thành bảng `cols` cột, đánh số chạy DỌC từng cột như phiếu tô trắc nghiệm thật:
 * 10 câu / 4 cột → cột 1: 1–3, cột 2: 4–6, cột 3: 7–8, cột 4: 9–10 (các cột dài bằng nhau, chênh nhau tối đa 1).
 */
export function byColumns<T>(items: T[], cols: number): (T | null)[][] {
  const n = items.length;
  const c = Math.max(1, Math.min(cols, n));
  const rows = Math.ceil(n / c);
  const full = n % c || c; // số cột đủ `rows` câu; các cột sau ít hơn 1 câu
  const start = (k: number) => k * rows - Math.max(0, k - full);
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, k) => {
      if (k >= c) return null;
      const len = k < full ? rows : rows - 1;
      return r < len ? items[start(k) + r] : null;
    }),
  );
}

/** Phiếu trả lời: trắc nghiệm (ô trống hoặc khoanh tròn), Đúng/Sai, trả lời ngắn; tự luận khi in tờ riêng. */
function AnswerSheet({ questions, layout, withEssay }: { questions: AssessmentQuestion[]; layout: PaperLayout; withEssay: boolean }) {
  const parts = numbered(questions);
  const choice = parts.find((p) => p.key === 'CHOICE')?.items ?? [];
  const tf = layout.sheetAllParts ? (parts.find((p) => p.key === 'TRUE_FALSE')?.items ?? []) : [];
  const short = layout.sheetAllParts ? (parts.find((p) => p.key === 'SHORT')?.items ?? []) : [];
  const essay = withEssay ? (parts.find((p) => p.key === 'ESSAY')?.items ?? []) : [];
  if (!choice.length && !tf.length && !short.length && !essay.length) return null;
  const bubbles = layout.bubbleStyle === 'bubbles';
  const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const tfCols = Math.max(0, ...tf.map((x) => (x.q.type === 'TRUE_FALSE' ? x.q.statements.length : 0)));
  return (
    <div style={{ marginTop: '8pt' }}>
      <p style={{ ...S.p, ...S.center, fontWeight: 'bold' }}>PHIẾU TRẢ LỜI</p>
      {choice.length > 0 && (
        <>
          <p style={{ ...S.p, fontWeight: 'bold' }}>
            Trắc nghiệm nhiều lựa chọn <i style={{ fontWeight: 'normal' }}>{bubbles ? '(khoanh tròn hoặc tô kín chữ cái đúng)' : '(ghi chữ cái đáp án đúng vào ô)'}</i>
          </p>
          {bubbles ? (
            <table style={S.table}>
              <tbody>
                {byColumns(choice, 4).map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) =>
                      cell ? (
                        <td key={cell.no} style={{ ...S.bordered, width: '25%', whiteSpace: 'nowrap' }}>
                          <b>{cell.no}.</b>{' '}
                          <span style={{ fontFamily: BUBBLE_FONT, fontSize: '1.15em', letterSpacing: '3pt' }}>
                            {Array.from({ length: cell.q.type === 'SINGLE_CHOICE' || cell.q.type === 'MULTIPLE_CHOICE' ? cell.q.options.length : 4 }, (_, k) => CIRCLED(k)).join(' ')}
                          </span>
                        </td>
                      ) : (
                        <td key={`e${ci}`} style={{ ...S.bordered, width: '25%' }} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table style={S.table}>
              <tbody>
                {chunk(choice, 10).map((row, i) => (
                  <Fragment key={i}>
                    <tr>
                      <td style={{ ...TH, width: '12%' }}>Câu</td>
                      {row.map(({ no }) => (
                        <td key={no} style={{ ...S.bordered, ...S.center }}>
                          {no}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td style={TH}>Đáp án</td>
                      {row.map(({ no }) => (
                        <td key={no} style={{ ...S.bordered, height: '7mm' }} />
                      ))}
                    </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {tf.length > 0 && (
        <>
          <p style={{ ...S.p, fontWeight: 'bold', marginTop: '6pt' }}>
            Trắc nghiệm Đúng – Sai <i style={{ fontWeight: 'normal' }}>{bubbles ? '(khoanh Đ hoặc S ở mỗi ý)' : '(ghi Đ hoặc S vào mỗi ô)'}</i>
          </p>
          <table style={S.table}>
            <tbody>
              <tr>
                <td style={{ ...TH, width: '14%' }}>Câu</td>
                {Array.from({ length: tfCols }, (_, k) => (
                  <td key={k} style={TH}>
                    {String.fromCharCode(97 + k)})
                  </td>
                ))}
              </tr>
              {tf.map(({ q, no }) => (
                <tr key={no}>
                  <td style={{ ...S.bordered, ...S.center }}>{no}</td>
                  {Array.from({ length: tfCols }, (_, k) => (
                    <td key={k} style={{ ...S.bordered, ...S.center, height: '7mm' }}>
                      {bubbles && q.type === 'TRUE_FALSE' && k < q.statements.length ? 'Đ   /   S' : ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {short.length > 0 && (
        <>
          <p style={{ ...S.p, fontWeight: 'bold', marginTop: '6pt' }}>Trả lời ngắn / điền khuyết</p>
          {short.map(({ q, no }) => (
            <Fragment key={no}>
              <p style={S.p}>
                <b>Câu {no}:</b>{' '}
                {q.type === 'FILL_BLANK'
                  ? parseBlanks(q.text)
                      .answers.map((_, k) => `(${k + 1}) ……………………`)
                      .join('  ')
                  : '……………………………………………………………………………………'}
              </p>
              {q.type === 'SHORT_ANSWER' && layout.shortLines > 1 && <DotLines n={layout.shortLines - 1} dots={35} />}
            </Fragment>
          ))}
        </>
      )}
      {essay.length > 0 && (
        <>
          <p style={{ ...S.p, fontWeight: 'bold', marginTop: '6pt' }}>Bài làm phần tự luận</p>
          {essay.map(({ q, no }) => (
            <div key={no}>
              <p style={{ ...S.p, fontWeight: 'bold' }}>Câu {no}.</p>
              <EssaySpace points={q.points} layout={layout} />
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function EssaySpace({ points, layout }: { points: number; layout: PaperLayout }) {
  const n = layout.essayLines > 0 ? layout.essayLines : Math.max(1, Math.round(points * layout.linesPerPoint));
  if (layout.essayStyle === 'none' || (layout.essayLines === 0 && layout.linesPerPoint === 0)) return null;
  if (layout.essayStyle === 'box')
    return (
      // Bảng một ô (không dùng div có chiều cao): Word bỏ qua chiều cao của div
      <table style={{ ...S.table, margin: '3pt 0' }}>
        <tbody>
          <tr style={{ height: `${n * 8}mm` }}>
            <td style={{ border: '1px solid #000', height: `${n * 8}mm`, padding: 0 }}>&nbsp;</td>
          </tr>
        </tbody>
      </table>
    );
  return <Lines n={n} />;
}

const DOT = '…';
/**
 * Dòng chấm "……" thêm cho câu trả lời ngắn: cùng kiểu và cùng khoảng cách với dòng chấm đầu tiên
 * (mỗi dòng đúng một dòng chữ) — đoạn văn có chữ nên Word giữ nguyên, không gộp.
 */
function DotLines({ n, dots, indent }: { n: number; dots: number; indent?: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <p key={i} style={{ ...S.p, paddingLeft: indent, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          {DOT.repeat(dots)}
        </p>
      ))}
    </>
  );
}

/**
 * Dòng kẻ chấm để viết. Dùng bảng (mỗi dòng một hàng cao 8mm, viền dưới chấm):
 * Word gộp các đoạn trống cùng viền thành một khối và bỏ qua chiều cao đoạn → dòng kẻ bằng đoạn văn biến mất khi mở bằng Word.
 */
function Lines({ n }: { n: number }) {
  return (
    <table style={S.table}>
      <tbody>
        {Array.from({ length: n }, (_, i) => (
          <tr key={i} style={{ height: '8mm' }}>
            <td style={{ borderBottom: '1px dotted #000', height: '8mm', padding: 0, verticalAlign: 'bottom' }}>&nbsp;</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function QuestionBlock({ q, no, layout }: { q: AssessmentQuestion; no: number; layout: PaperLayout }) {
  const img = q.image;
  const align = img?.align ?? 'left';
  const beside = !!img && !!img.wrap && align !== 'center';
  const head = (
    <>
      {/* Ảnh cạnh chữ: đặt trước đoạn văn, thả trôi trái/phải để chữ và phương án chạy bên cạnh */}
      {beside && <PrintImg id={img.id} pct={Math.min(img.width ?? 40, 60)} float={align === 'right' ? 'right' : 'left'} />}
      <p style={{ ...S.p, marginTop: '5pt', whiteSpace: 'pre-wrap' }}>
        <b>Câu {no}</b>
        {q.type === 'ESSAY' || q.type === 'TRUE_FALSE' ? <b> ({pt(q.points)} điểm)</b> : null}. {q.type === 'FILL_BLANK' ? q.prompt || 'Điền vào chỗ trống:' : q.prompt}
        {q.type === 'MULTIPLE_CHOICE' && <i> (Có thể có nhiều đáp án đúng)</i>}
      </p>
      {img && !beside && (
        // Word đọc thuộc tính align của đoạn văn, trình duyệt đọc text-align
        <p {...{ align }} style={{ ...S.p, textAlign: align }}>
          <PrintImg id={img.id} pct={img.width ?? 60} />
        </p>
      )}
    </>
  );
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE': {
      const cols = optionColumns(q.options, !!q.optionImages?.some(Boolean), layout.fontSize);
      const rows: number[][] = [];
      for (let i = 0; i < q.options.length; i += cols) rows.push(Array.from({ length: Math.min(cols, q.options.length - i) }, (_, k) => i + k));
      return (
        <div style={{ pageBreakInside: 'avoid' }}>
          {head}
          <table style={S.table}>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((k) => (
                    <td key={k} style={{ ...S.cell, width: `${100 / cols}%`, paddingLeft: '12pt' }}>
                      {/* Dấu cách không ngắt: chữ "A." luôn dính với nội dung phương án */}
                      <b>{L(k)}.</b>
                      {' '}
                      {q.options[k]}
                      {q.optionImages?.[k] && (
                        <>
                          <br />
                          <PrintImg id={q.optionImages[k]!} pct={cols === 4 ? 22 : 40} />
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'TRUE_FALSE':
      return (
        <div style={{ pageBreakInside: 'avoid' }}>
          {head}
          <table style={{ ...S.table, marginTop: '2pt' }}>
            <tbody>
              <tr>
                <td style={{ ...S.bordered, ...S.center, width: '8%', fontWeight: 'bold' }}>Ý</td>
                <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold' }}>Nội dung</td>
                <td style={{ ...S.bordered, ...S.center, width: '9%', fontWeight: 'bold' }}>Đúng</td>
                <td style={{ ...S.bordered, ...S.center, width: '9%', fontWeight: 'bold' }}>Sai</td>
              </tr>
              {q.statements.map((s, i) => (
                <tr key={i}>
                  <td style={{ ...S.bordered, ...S.center }}>{String.fromCharCode(97 + i)})</td>
                  <td style={S.bordered}>{s.text}</td>
                  <td style={S.bordered} />
                  <td style={S.bordered} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'FILL_BLANK':
      return (
        <div style={{ pageBreakInside: 'avoid' }}>
          {head}
          <p style={{ ...S.p, paddingLeft: '12pt', whiteSpace: 'pre-wrap' }}>{blankText(q.text)}</p>
        </div>
      );
    case 'SHORT_ANSWER':
      return (
        <div style={{ pageBreakInside: 'avoid' }}>
          {head}
          {layout.answerLinesShort && !(layout.answerSheet !== 'none' && layout.sheetAllParts) && (
            <>
              <p style={{ ...S.p, paddingLeft: '12pt' }}>Trả lời: ………………………………………………………………………</p>
              {layout.shortLines > 1 && <DotLines n={layout.shortLines - 1} dots={31} indent="12pt" />}
            </>
          )}
        </div>
      );
    case 'ESSAY':
      return (
        <div>
          {head}
          {layout.answerSheet !== 'separate' && <EssaySpace points={q.points} layout={layout} />}
        </div>
      );
  }
}

function ExamBody({ questions, layout, totalPoints }: { questions: AssessmentQuestion[]; layout: PaperLayout; totalPoints: number }) {
  const parts = examParts(questions);
  const raw = questions.reduce((t, q) => t + q.points, 0);
  const scale = (p: number) => (raw > 0 && Math.abs(raw - totalPoints) > 0.001 ? Math.round((p / raw) * totalPoints * 100) / 100 : p);
  let no = 0;
  const onSheet = (key: string) => layout.answerSheet !== 'none' && (key === 'CHOICE' || (layout.sheetAllParts && (key === 'TRUE_FALSE' || key === 'SHORT')) || (key === 'ESSAY' && layout.answerSheet === 'separate'));
  const sheetHint = layout.answerSheet === 'separate' ? 'Học sinh làm bài trên phiếu trả lời.' : 'Học sinh ghi đáp án vào khung trả lời ở đầu đề.';
  return (
    <>
      {layout.answerSheet === 'top' && <AnswerSheet questions={questions} layout={layout} withEssay={false} />}
      {parts.map((p) => (
        <div key={p.key} style={{ marginTop: '9pt' }}>
          <p style={{ ...S.p, fontWeight: 'bold' }}>
            {parts.length > 1 ? `PHẦN ${p.roman}. ` : ''}
            {p.title} ({pt(scale(p.points))} điểm)
          </p>
          {(onSheet(p.key) || p.hint) && <p style={{ ...S.p, fontStyle: 'italic' }}>{onSheet(p.key) ? sheetHint : p.hint}</p>}
          {p.questions.map((q) => {
            no += 1;
            return (
              <Fragment key={q.id}>
                <QuestionBlock q={q} no={no} layout={layout} />
                {q.image?.wrap && <div style={{ clear: 'both' }} />}
              </Fragment>
            );
          })}
        </div>
      ))}
      <p style={{ ...S.p, ...S.center, marginTop: '12pt', fontWeight: 'bold' }}>{layout.endText}</p>
      {(layout.infoSbd || layout.showProctors || layout.scoreStyle !== 'none') && (
        <p style={{ ...S.p, ...S.center, fontStyle: 'italic', fontSize: '0.85em' }}>(Giáo viên coi kiểm tra không giải thích gì thêm)</p>
      )}
    </>
  );
}

function KeyPage({ versions, layout, totalPoints, title }: { versions: { code: number | null; questions: AssessmentQuestion[] }[]; layout: PaperLayout; totalPoints: number; title: string }) {
  const raw = versions[0]?.questions.reduce((t, q) => t + q.points, 0) ?? 0;
  const conv = raw > 0 && Math.abs(raw - totalPoints) > 0.001 ? totalPoints / raw : 1;
  return (
    <div style={S.pageBreak}>
      <table style={S.table}>
        <tbody>
          <tr>
            <td style={{ ...S.cell, ...S.center, width: '42%' }}>
              {layout.agency && <p style={{ ...S.p, textTransform: 'uppercase' }}>{layout.agency}</p>}
              <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.school}</p>
            </td>
            <td style={{ ...S.cell, ...S.center }}>
              <p style={{ ...S.p, fontWeight: 'bold' }}>ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM</p>
              <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.examName}</p>
              <p style={S.p}>
                Môn: {layout.subject}
                {layout.gradeLabel ? ` – ${layout.gradeLabel}` : ''}
                {layout.schoolYear ? ` · Năm học ${layout.schoolYear}` : ''}
              </p>
            </td>
          </tr>
        </tbody>
      </table>
      <p style={{ ...S.p, marginTop: '6pt', fontStyle: 'italic' }}>
        {title} · Thang điểm {totalPoints}
        {conv !== 1 ? ` (điểm từng câu đã quy đổi về thang ${totalPoints})` : ''}
      </p>
      {versions.map((v) => {
        let no = 0;
        const parts = examParts(v.questions);
        return (
          <div key={v.code ?? 0} style={{ marginTop: '8pt' }}>
            {v.code !== null && <p style={{ ...S.p, fontWeight: 'bold', textDecoration: 'underline' }}>Mã đề {v.code}</p>}
            {parts.map((p) => {
              const first = no;
              no += p.questions.length;
              const nums = p.questions.map((_, i) => first + i + 1);
              return (
                <div key={p.key} style={{ marginTop: '4pt' }}>
                  <p style={{ ...S.p, fontWeight: 'bold' }}>
                    {parts.length > 1 ? `Phần ${p.roman}. ` : ''}
                    {p.title.charAt(0) + p.title.slice(1).toLowerCase()} ({pt(Math.round(p.points * conv * 100) / 100)} điểm)
                  </p>
                  {p.key === 'CHOICE' ? (
                    <table style={S.table}>
                      <tbody>
                        {Array.from({ length: Math.ceil(nums.length / 10) }, (_, r) => nums.slice(r * 10, r * 10 + 10)).map((row, ri) => (
                          <Fragment key={ri}>
                            <tr key={`n${ri}`}>
                              <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', width: '12%' }}>Câu</td>
                              {row.map((n) => (
                                <td key={n} style={{ ...S.bordered, ...S.center }}>
                                  {n}
                                </td>
                              ))}
                            </tr>
                            <tr key={`k${ri}`}>
                              <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold' }}>Đáp án</td>
                              {row.map((n) => {
                                const q = p.questions[n - first - 1];
                                const key = q.type === 'SINGLE_CHOICE' ? L(q.answer) : q.type === 'MULTIPLE_CHOICE' ? q.answers.map(L).join(',') : '';
                                return (
                                  <td key={n} style={{ ...S.bordered, ...S.center, fontWeight: 'bold' }}>
                                    {key}
                                  </td>
                                );
                              })}
                            </tr>
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table style={S.table}>
                      <tbody>
                        <tr>
                          <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', width: '10%' }}>Câu</td>
                          <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold' }}>{p.key === 'ESSAY' ? 'Nội dung / hướng dẫn chấm' : 'Đáp án'}</td>
                          <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', width: '11%' }}>Điểm</td>
                        </tr>
                        {p.questions.map((q, i) => (
                          <tr key={q.id}>
                            <td style={{ ...S.bordered, ...S.center }}>{first + i + 1}</td>
                            <td style={{ ...S.bordered, whiteSpace: 'pre-wrap' }}>
                              {q.type === 'ESSAY' ? q.guide || <i>(Giáo viên chấm theo đáp án tổ chuyên môn)</i> : q.type === 'FILL_BLANK' ? parseBlanks(q.text).answers.map((a, k) => `(${k + 1}) ${a.join(' / ')}`).join('; ') : answerKeyText(q)}
                              {q.type === 'TRUE_FALSE' && q.statements.length === 4 && <i> — Đúng 1 ý: 10%, 2 ý: 25%, 3 ý: 50%, 4 ý: 100% điểm câu.</i>}
                            </td>
                            <td style={{ ...S.bordered, ...S.center }}>{pt(Math.round(q.points * conv * 100) / 100)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      {layout.showSignatures && (
        <>
          {/* Word bỏ qua lề trên của bảng → chừa khoảng bằng một đoạn trống */}
          <p style={{ ...S.p, marginTop: '10pt' }}>&nbsp;</p>
          <table style={S.table}>
            <tbody>
              <tr>
                {layout.signers.map((s, i) => (
                  <td key={i} style={{ ...S.cell, ...S.center, width: '33%' }}>
                    <p style={{ ...S.p, fontWeight: 'bold' }}>{s}</p>
                    <p style={{ ...S.p, fontStyle: 'italic', fontSize: '0.85em' }}>(Ký, ghi rõ họ tên)</p>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function SheetHeader({ layout, code }: { layout: PaperLayout; code: number | null }) {
  return (
    <table style={S.table}>
      <tbody>
        <tr>
          <td style={{ ...S.cell, ...S.center, width: '42%' }}>
            {layout.agency && <p style={{ ...S.p, textTransform: 'uppercase' }}>{layout.agency}</p>}
            <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.school || '…………………………'}</p>
            {code !== null && (
              <table style={{ borderCollapse: 'collapse', margin: '4pt auto 0' }}>
                <tbody>
                  <tr>
                    <td style={{ ...S.bordered, fontWeight: 'bold' }}>Mã đề: {code}</td>
                  </tr>
                </tbody>
              </table>
            )}
          </td>
          <td style={{ ...S.cell, ...S.center }}>
            <p style={{ ...S.p, fontWeight: 'bold', fontSize: '1.15em' }}>PHIẾU TRẢ LỜI</p>
            <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.examName}</p>
            <p style={S.p}>
              Môn: {layout.subject}
              {layout.gradeLabel ? ` – ${layout.gradeLabel}` : ''}
              {layout.schoolYear ? ` · Năm học ${layout.schoolYear}` : ''}
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Toàn bộ nội dung in: các mã đề (mỗi mã bắt đầu trang mới) + trang đáp án. */
export function ExamSheet({ seed, title, questions, layout, totalPoints, pageWrap }: { seed: string; title: string; questions: AssessmentQuestion[]; layout: PaperLayout; totalPoints: number; pageWrap?: (node: ReactNode, key: string) => ReactNode }) {
  // Từ 2 mã đề trở lên luôn in mã đề để phân biệt; 1 mã đề thì theo tuỳ chọn "In ô mã đề"
  const withCode = layout.versions > 1 || layout.showCode;
  const versions = Array.from({ length: layout.versions }, (_, i) => ({ code: withCode ? layout.firstCode + i : null, questions: examVersion(questions, i, seed) }));
  const wrap = pageWrap ?? ((n: ReactNode) => n);
  const separate = layout.answerSheet === 'separate';
  return (
    <div style={S.page(layout.fontSize)}>
      {versions.map((v, i) => (
        <Fragment key={i}>
          {wrap(
            <div style={i > 0 ? S.pageBreak : undefined}>
              <Header layout={layout} code={v.code} totalPoints={totalPoints} />
              {/* Phiếu tờ riêng: đề chỉ còn dòng họ tên; khung điểm, chữ ký giám thị chuyển sang phiếu */}
              <StudentBox layout={layout} withScore={!separate} withProctors={!separate} />
              <ExamBody questions={v.questions} layout={layout} totalPoints={totalPoints} />
            </div>,
            `v${i}`,
          )}
          {separate &&
            wrap(
              <div style={S.pageBreak}>
                <SheetHeader layout={layout} code={v.code} />
                <StudentBox layout={layout} />
                <AnswerSheet questions={v.questions} layout={layout} withEssay />
              </div>,
              `s${i}`,
            )}
        </Fragment>
      ))}
      {layout.includeKey && questions.length > 0 && wrap(<KeyPage versions={versions} layout={layout} totalPoints={totalPoints} title={title} />, 'key')}
    </div>
  );
}

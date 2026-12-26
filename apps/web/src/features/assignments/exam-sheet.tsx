/**
 * Tờ đề kiểm tra để in / xuất Word. Chỉ dùng style nội tuyến + bảng (không dùng Tailwind/flex)
 * để cùng một HTML hiển thị đúng khi in trình duyệt và khi mở bằng Microsoft Word.
 */
import { createContext, Fragment, useContext, type CSSProperties, type ReactNode } from 'react';
import {
  answerKeyText,
  blankText,
  editStyleBoxed,
  editStyleCss,
  examGroups,
  printVersions,
  lettersOnly,
  optionColumns,
  paperGeometry,
  parseBlanks,
  partOf,
  questionImageUrl,
  questionNumbers,
  textWidthEm,
  QUESTION_FORMAT_DEFAULTS,
  type AssessmentQuestion,
  type EditStyle,
  type ExamGroup,
  type NoteRuns,
  type PaperLayout,
  type PaperSignature,
  type PartKey,
  noteBoxRanges,
  noteParts,
  noteStarts,
  remapRuns,
  splitRuns,
  styleAt,
} from '@teacheros/shared';
import { HskAnswerCard } from './hsk-answer-card';

const L = (i: number) => String.fromCharCode(65 + i);
/** Đáp án dạng chữ cố định (TRUE/FALSE/NOT GIVEN, √/×, i–viii) ghi nguyên chữ trong bảng đáp án. */
const FIXED_KEY = /^(true|false|not given|yes|no|√|×|x{0,1}(i{1,3}|iv|v|vi{1,3}|ix|x))$/i;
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

/** Định dạng riêng từng chỗ (sửa trực tiếp trên tờ đề): layout.styles theo mã `data-edit`. */
const NO_STYLES: Record<string, EditStyle> = {};
const StylesCtx = createContext<Record<string, EditStyle>>(NO_STYLES);

/** Định dạng từng chữ trong khung chú thích (layout.noteRuns). */
const NO_RUNS: Record<string, NoteRuns> = {};
const RunsCtx = createContext<Record<string, NoteRuns>>(NO_RUNS);

/**
 * sx(key) → style định dạng riêng của chỗ `key` (đặt SAU style gốc để đè lên).
 * `inline` = chữ ngắn trên một dòng: có tô nền / viền thì thêm khoảng đệm cho đẹp.
 */
function useSx() {
  const styles = useContext(StylesCtx);
  return (key: string | undefined, inline = false): CSSProperties => {
    if (!key) return {};
    const s = styleAt(styles, key);
    if (!s) return {};
    const css = editStyleCss(s) as CSSProperties;
    return inline && editStyleBoxed(s) ? { padding: '1pt 3pt', ...css } : css;
  };
}

/** Căn lề chung của mọi câu; căn trái thì không ghi gì (như tờ đề trước nay) */
const AlignCtx = createContext<CSSProperties>({});
const alignCss = (a: PaperLayout['questionAlign']): CSSProperties => (a === 'left' ? {} : { textAlign: a });

/** Bề rộng một cột chữ (mm) của khổ giấy đang chọn; A4 dọc một cột = 178. */
const colWidth = (layout: PaperLayout) => paperGeometry(layout).colW;
const ColCtx = createContext(178);
/** Cột hẹp (A4 ngang 3 cột, A4 dọc 2 cột): tiêu đề xếp dọc, bảng ít ô hơn trên một hàng */
const isNarrow = (layout: PaperLayout) => colWidth(layout) < 115;

/** Chữ ký trên tờ đề: `selected` chỉ dùng ở bản xem trước đang chỉnh. */
const SignCtx = createContext<{ list: PaperSignature[]; selected?: string }>({ list: [] });
/** Chiều cao cả chữ ký lẫn dòng tên, mm */
const signHeight = (s: PaperSignature) => s.w * s.ratio + (s.name ? 7 : 0);

/** Mốc cao 0 trong nội dung đề; chữ ký gắn vào mốc và nằm nổi trên chữ (xem PaperSignature). */
function SignAnchor({ at }: { at: string }) {
  const { list, selected } = useContext(SignCtx);
  const col = useContext(ColCtx);
  return (
    <div data-sig-at={at} style={{ position: 'relative', height: 0 }}>
      {list
        .filter((s) => s.at === at)
        .map((s) => (
          <div key={s.id} data-sig={s.id} data-sig-on={selected === s.id ? '' : undefined} style={{ position: 'absolute', left: `${Math.max(0, Math.min(s.x, col - s.w))}mm`, top: `${s.y}mm`, width: `${s.w}mm`, zIndex: 3, lineHeight: 1.2 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={questionImageUrl(s.fileId)} alt={s.name ? `Chữ ký ${s.name}` : 'Chữ ký'} draggable={false} style={{ display: 'block', width: `${s.w}mm`, height: `${(s.w * s.ratio).toFixed(2)}mm`, maxWidth: 'none' }} />
            {s.name && <p style={{ margin: '1mm 0 0', display: 'flex', justifyContent: 'center', whiteSpace: 'nowrap', fontWeight: 'bold', fontFamily: '"Times New Roman", Times, serif', fontSize: '12pt', color: '#000', pointerEvents: 'none' }}>{s.name}</p>}
            {selected === s.id && <span data-sig-handle="" />}
          </div>
        ))}
    </div>
  );
}

/** Chừa đủ giấy trắng cho chữ ký ở cuối trang (chữ ký nằm nổi nên tự nó không chiếm chỗ). */
function SignSpace({ at, less = 0 }: { at: string; less?: number }) {
  const { list } = useContext(SignCtx);
  const h = Math.max(0, ...list.filter((s) => s.at === at).map((s) => s.y + signHeight(s) + 2 - less));
  return h ? <div style={{ height: `${h.toFixed(1)}mm` }} /> : null;
}

/** Ảnh trong đề in: cỡ theo % bề rộng vùng chữ khổ A4 (~640px), có thuộc tính width để Word hiểu đúng cỡ. */
function PrintImg({ id, pct, float, cell }: { id: string; pct: number; float?: 'left' | 'right'; /** ảnh trong ô phương án */ cell?: boolean }) {
  const col = useContext(ColCtx) / 178;
  // Cột hẹp: ảnh thu nhỏ theo cột, nhưng chậm hơn bề rộng cột để hình vẫn đọc được (tối đa kín cột)
  const w = Math.round(col === 1 ? 6.4 * pct : Math.min(640 * col, 6.4 * pct * (float || cell ? col : Math.sqrt(col))));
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

/** Tiêu đề hai cột (trường | tên đề); cột chữ hẹp thì xếp trường ở trên, tên đề ở dưới. */
function TwoCells({ left, right, narrow }: { left: ReactNode; right: ReactNode; narrow: boolean }) {
  if (narrow)
    return (
      <div style={S.center}>
        {left}
        <div style={{ marginTop: '6pt' }}>{right}</div>
      </div>
    );
  return (
    <table style={S.table}>
      <tbody>
        <tr>
          <td style={{ ...S.cell, ...S.center, width: '42%' }}>{left}</td>
          <td style={{ ...S.cell, ...S.center }}>{right}</td>
        </tr>
      </tbody>
    </table>
  );
}

function Header({ layout, code, totalPoints }: { layout: PaperLayout; code: number | null; totalPoints: number }) {
  const sx = useSx();
  return (
    <TwoCells
      narrow={isNarrow(layout)}
      left={
        <>
            {layout.agency && (
              <p data-edit="L:agency" style={{ ...S.p, textTransform: 'uppercase', textWrap: 'balance', ...sx('L:agency') }}>
                {layout.agency}
              </p>
            )}
            <p data-edit="L:school" style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase', textWrap: 'balance', ...sx('L:school') }}>
              {layout.school || '…………………………'}
            </p>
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
        </>
      }
      right={
        <>
            <p data-edit="L:examName" style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase', textWrap: 'balance', ...sx('L:examName') }}>
              {layout.examName}
            </p>
            <p style={{ ...S.p, fontWeight: 'bold' }}>
              Môn: <span data-edit="L:subject" style={sx('L:subject', true)}>{layout.subject}</span>
              {layout.gradeLabel ? (
                <>
                  {' – '}
                  <span data-edit="L:gradeLabel" style={sx('L:gradeLabel', true)}>{layout.gradeLabel}</span>
                </>
              ) : (
                ''
              )}
            </p>
            {layout.schoolYear && (
              <p style={S.p}>
                Năm học: <span data-edit="L:schoolYear" style={sx('L:schoolYear', true)}>{layout.schoolYear}</span>
              </p>
            )}
            <p style={S.p}>
              Thời gian làm bài: <span data-edit="L:duration" style={sx('L:duration', true)}>{layout.duration}</span>
              {totalPoints !== 10 ? ` · Thang điểm ${totalPoints}` : ''}
            </p>
            {layout.note && (
              <p data-edit="L:note" style={{ ...S.p, fontStyle: 'italic', ...sx('L:note') }}>
                {layout.note}
              </p>
            )}
        </>
      }
    />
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
      {fields.length > 0 &&
        (colWidth(layout) < 150 ? (
          <>
            {layout.infoName && <p style={{ ...S.p, marginTop: '8pt', whiteSpace: 'nowrap', overflow: 'hidden' }}>Họ và tên: {DOT.repeat(dotsToFill(layout, 'Họ và tên: '))}</p>}
            {fields.length > (layout.infoName ? 1 : 0) && <p style={{ ...S.p, marginTop: layout.infoName ? undefined : '8pt' }}>{fields.slice(layout.infoName ? 1 : 0).join('  ')}</p>}
          </>
        ) : (
          <p style={{ ...S.p, marginTop: '8pt' }}>{fields.join('   ')}</p>
        ))}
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

/** Các câu theo dạng phần (trắc nghiệm / Đúng–Sai / trả lời ngắn / tự luận), mang số thứ tự in. */
function numbered(questions: AssessmentQuestion[], layout: PaperLayout) {
  const nums = questionNumbers(questions, layout.restartNumbering, layout.startNumber);
  const items = examGroups(questions).flatMap((g) => g.questions.map((q) => ({ q, no: nums.get(q.id) ?? 0 })));
  return (key: PartKey) => items.filter((x) => partOf(x.q.type) === key);
}

/** Nhãn số câu: "Câu 3", "Question 3" hoặc chỉ "3". */
const qLabel = (layout: PaperLayout, no: number) => (layout.numberLabel ? `${layout.numberLabel} ${no}` : `${no}`);

/** Dạng phần chung của một phần in (để biết phần nào làm trên phiếu trả lời). */
function groupKind(g: ExamGroup): PartKey | null {
  if (g.kind) return g.kind;
  const kinds = new Set(g.questions.map((q) => partOf(q.type)));
  return kinds.size === 1 ? [...kinds][0] : null;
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
  const of = numbered(questions, layout);
  const choice = of('CHOICE');
  const tf = layout.sheetAllParts ? of('TRUE_FALSE') : [];
  const short = layout.sheetAllParts ? of('SHORT') : [];
  const essay = withEssay ? of('ESSAY') : [];
  if (!choice.length && !tf.length && !short.length && !essay.length) return null;
  const bubbles = layout.bubbleStyle === 'bubbles';
  const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const tfCols = Math.max(0, ...tf.map((x) => (x.q.type === 'TRUE_FALSE' ? x.q.statements.length : 0)));
  // Số vòng tròn mỗi câu; câu nhiều phương án (A–F…) cần ô rộng hơn → bớt số cột để phiếu luôn vừa khổ giấy
  const optCount = (q: AssessmentQuestion) => (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE' ? q.options.length : 4);
  const maxOpts = Math.max(0, ...choice.map((x) => optCount(x.q)));
  const fullCols = maxOpts <= 4 ? 4 : maxOpts <= 6 ? 3 : 2;
  const sheetCols = Math.max(1, Math.min(fullCols, Math.floor((fullCols * colWidth(layout)) / 178 + 0.15)));
  const perRow = isNarrow(layout) ? 5 : 10;
  const bubbleGap = maxOpts <= 4 ? '3pt' : '1.5pt';
  return (
    <div style={{ marginTop: '8pt' }}>
      <p style={{ ...S.p, ...S.center, fontWeight: 'bold' }}>PHIẾU TRẢ LỜI</p>
      {choice.length > 0 && (
        <>
          <p style={{ ...S.p, fontWeight: 'bold' }}>
            Trắc nghiệm nhiều lựa chọn <i style={{ fontWeight: 'normal' }}>{bubbles ? '(khoanh tròn hoặc tô kín chữ cái đúng)' : '(ghi chữ cái đáp án đúng vào ô)'}</i>
          </p>
          {bubbles ? (
            <table style={{ ...S.table, tableLayout: 'fixed' }}>
              <tbody>
                {byColumns(choice, sheetCols).map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) =>
                      cell ? (
                        <td key={cell.no} style={{ ...S.bordered, width: `${100 / sheetCols}%`, overflowWrap: 'anywhere' }}>
                          <b style={{ whiteSpace: 'nowrap' }}>{cell.no}.</b>{' '}
                          <span style={{ fontFamily: BUBBLE_FONT, fontSize: '1.15em', letterSpacing: bubbleGap }}>
                            {Array.from({ length: optCount(cell.q) }, (_, k) => CIRCLED(k)).join(' ')}
                          </span>
                        </td>
                      ) : (
                        <td key={`e${ci}`} style={{ ...S.bordered, width: `${100 / sheetCols}%` }} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table style={S.table}>
              <tbody>
                {chunk(choice, perRow).map((row, i) => (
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
                      <td style={{ ...TH, whiteSpace: 'nowrap' }}>Đáp án</td>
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
                <b>{qLabel(layout, no)}:</b>{' '}
                {q.type === 'FILL_BLANK'
                  ? parseBlanks(q.text)
                      .answers.map((_, k) => `(${k + 1}) ……………………`)
                      .join('  ')
                  : DOT.repeat(dotsToFill(layout, `${qLabel(layout, no)}: `, 0, true))}
              </p>
              {q.type === 'SHORT_ANSWER' && layout.shortLines > 1 && <DotLines n={layout.shortLines - 1} dots={dotsToFill(layout)} />}
            </Fragment>
          ))}
        </>
      )}
      {essay.length > 0 && (
        <>
          <p style={{ ...S.p, fontWeight: 'bold', marginTop: '6pt' }}>Bài làm phần tự luận</p>
          {essay.map(({ q, no }) => (
            <div key={no}>
              <p style={{ ...S.p, fontWeight: 'bold' }}>{qLabel(layout, no)}.</p>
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
/** Bề rộng một cột chữ (pt), khổ A4 dọc = 504 — cùng số đo với optionColumns trong shared exam-layout. */
const linePt = (layout: PaperLayout) => (504 * colWidth(layout)) / 178;
/**
 * Số dấu "…" vừa kín một dòng: dấu "…" của Times rộng đúng 1 em, trừ phần chữ đứng trước và lề thụt.
 * Chừa 1 dấu cho an toàn để Word không đẩy dấu cuối xuống dòng mới.
 */
function dotsToFill(layout: PaperLayout, prefix = '', indentPt = 0, bold = false): number {
  const prefixEm = textWidthEm(prefix) * (bold ? 1.08 : 1);
  return Math.max(4, Math.floor((linePt(layout) - indentPt) / layout.fontSize - prefixEm) - 1);
}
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

/** Câu có khung chú thích in ngay dưới: giữ câu cùng trang với khung. */
const noteBelow = (q: AssessmentQuestion, start: boolean) => q.notePos === 'below' && noteParts(q, start).question.length > 0;

/** Chữ trong khung chú thích thứ `index`, mỗi đoạn có định dạng riêng là một span (Word đọc được). */
function NoteText({ q, index, text, styleKey }: { q: AssessmentQuestion; index: number; text: string; styleKey: string }) {
  const saved = useContext(RunsCtx)[q.id];
  const base = styleAt(useContext(StylesCtx), styleKey);
  const range = noteBoxRanges(q.note)[index];
  if (!saved || !range) return text;
  const note = q.note ?? '';
  const runs = remapRuns(saved.runs, saved.text, note);
  return splitRuns(runs, range.s, range.e).map((r) => {
    // Gạch chân của cả khung không bỏ được ở span con → khung có chữ riêng thì gạch chân theo từng đoạn
    const st = base?.underline ? { ...r.st, underline: r.st?.underline ?? true } : r.st;
    const part = note.slice(r.s, r.e);
    return st ? (
      <span key={r.s} style={editStyleCss(st) as CSSProperties}>
        {part}
      </span>
    ) : (
      <Fragment key={r.s}>{part}</Fragment>
    );
  });
}

/** Khung chú thích in trước (mặc định) hoặc sau câu: bảng một ô có viền (Word và trình duyệt vẽ giống nhau). */
function NoteBox({ q, at, start }: { q: AssessmentQuestion; at: 'above' | 'middle' | 'below'; start: boolean }) {
  const sx = useSx();
  const runs = useContext(RunsCtx)[q.id];
  const align = useContext(AlignCtx);
  // Khung của phần luôn ở trên câu; khung riêng của câu theo vị trí đã chọn (trên / giữa câu hỏi và trả lời / dưới)
  const parts = noteParts(q, start);
  const pos = q.notePos ?? 'above';
  const boxes = at === 'above' ? [...parts.section, ...(pos === 'above' ? parts.question : [])] : pos === at ? parts.question : [];
  // Số thứ tự của khung đầu tiên in ở đây, tính trong cả chú thích của câu
  const first = at === 'above' ? 0 : parts.section.length;
  // Dòng "---" tách nhiều khung (vd khung ngữ pháp của phần + khung từ vựng của câu); sửa trên đề mở đúng khung vừa bấm
  if (!boxes.length) return null;
  return (
    <>
      {boxes.map((text, i) => {
        const styleKey = `Q:${q.id}:${first + i < parts.section.length ? 'snote' : 'note'}`;
        return (
        <table key={i} style={at === 'below' ? { ...S.table, margin: '3pt 0 6pt' } : at === 'middle' ? { ...S.table, margin: i ? '0 0 3pt' : '3pt 0 3pt', pageBreakAfter: 'avoid' } : { ...S.table, margin: i ? '0 0 3pt' : '6pt 0 3pt', pageBreakAfter: 'avoid' }}>
          <tbody>
            <tr>
              <td data-edit={`Q:${q.id}:note`} data-text={q.note} data-box={first + i} style={{ border: '1px solid #000', padding: '4pt 7pt', whiteSpace: 'pre-wrap', verticalAlign: 'top', ...align, ...sx(styleKey), ...(runs ? { textDecoration: 'none' } : null) }}>
                <NoteText q={q} index={first + i} text={text} styleKey={styleKey} />
              </td>
            </tr>
          </tbody>
        </table>
        );
      })}
    </>
  );
}

function QuestionBlock({ q, no, layout, start = false }: { q: AssessmentQuestion; no: number; layout: PaperLayout; start?: boolean }) {
  const sx = useSx();
  const common = useContext(AlignCtx);
  const indent = layout.optionIndent;
  const img = q.image;
  const align = img?.align ?? 'left';
  const beside = !!img && !!img.wrap && align !== 'center';
  const head = (
    <>
      {/* Ảnh cạnh chữ: đặt trước đoạn văn, thả trôi trái/phải để chữ và phương án chạy bên cạnh */}
      {beside && <PrintImg id={img.id} pct={Math.min(img.width ?? 40, 60)} float={align === 'right' ? 'right' : 'left'} />}
      {/* Q:<id>:head = cả dòng câu hỏi (số câu + lời câu) — định dạng nhiều câu cùng lúc */}
      <p style={{ ...S.p, marginTop: `${layout.questionGap}pt`, whiteSpace: 'pre-wrap', ...common, ...sx(`Q:${q.id}:head`) }}>
        <b>{qLabel(layout, no)}</b>
        {layout.showPoints && (q.type === 'ESSAY' || q.type === 'TRUE_FALSE') ? <b> ({pt(q.points)} điểm)</b> : null}. <span data-edit={`Q:${q.id}:prompt`} style={sx(`Q:${q.id}:prompt`, true)}>{q.type === 'FILL_BLANK' ? q.prompt || 'Điền vào chỗ trống:' : q.prompt}</span>
        {q.type === 'MULTIPLE_CHOICE' && <i> (Có thể có nhiều đáp án đúng)</i>}
      </p>
      {img && !beside && (
        // Word đọc thuộc tính align của đoạn văn, trình duyệt đọc text-align
        <p {...{ align }} style={{ ...S.p, textAlign: align }}>
          <PrintImg id={img.id} pct={img.width ?? 60} />
        </p>
      )}
      {/* Khung chú thích đặt giữa lời câu hỏi và phần trả lời */}
      <NoteBox q={q} at="middle" start={start} />
    </>
  );
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE': {
      // Phương án chỉ là chữ cái (câu nghe, chọn tranh): in gọn (A) (B) (C) trên một dòng
      if (lettersOnly(q.options) && !q.optionImages?.some(Boolean))
        return (
          <div style={{ pageBreakInside: 'avoid' }}>
            {head}
            <p style={{ ...S.p, paddingLeft: `${indent}pt`, letterSpacing: '1pt', ...alignCss(layout.optionAlign) }}>{q.options.map((_, k) => `(${L(k)})`).join('    ')}</p>
          </div>
        );
      const cols = layout.optionCols || optionColumns(q.options, !!q.optionImages?.some(Boolean), layout.fontSize, linePt(layout));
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
                    <td key={k} style={{ ...S.cell, width: `${100 / cols}%`, paddingLeft: `${indent}pt`, ...alignCss(layout.optionAlign) }}>
                      {/* Dấu cách không ngắt: chữ "A." luôn dính với nội dung phương án */}
                      <b>{L(k)}.</b>
                      {' '}
                      <span data-edit={`Q:${q.id}:opt:${k}`} data-text={q.options[k]} style={sx(`Q:${q.id}:opt:${k}`, true)}>{q.options[k]}</span>
                      {q.optionImages?.[k] && (
                        <>
                          <br />
                          <PrintImg cell id={q.optionImages[k]!} pct={cols === 4 ? 22 : 40} />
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
                  <td data-edit={`Q:${q.id}:stmt:${i}`} data-text={s.text} style={{ ...S.bordered, ...common, ...sx(`Q:${q.id}:stmt:${i}`) }}>
                    {s.text}
                  </td>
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
          <p data-edit={`Q:${q.id}:text`} style={{ ...S.p, paddingLeft: `${indent}pt`, whiteSpace: 'pre-wrap', ...common, ...sx(`Q:${q.id}:text`) }}>
            {blankText(q.text)}
          </p>
        </div>
      );
    case 'SHORT_ANSWER':
      if (layout.paperStyle === 'worksheet')
        return (
          <div style={{ pageBreakInside: 'avoid' }}>
            {head}
            {layout.answerLinesShort && !HAS_BLANK.test(q.prompt) && <Lines n={layout.shortLines} />}
          </div>
        );
      return (
        <div style={{ pageBreakInside: 'avoid' }}>
          {head}
          {layout.answerLinesShort && !(layout.answerSheet !== 'none' && layout.sheetAllParts) && (
            <>
              <p style={{ ...S.p, paddingLeft: `${indent}pt`, whiteSpace: 'nowrap', overflow: 'hidden' }}>Trả lời: {DOT.repeat(dotsToFill(layout, 'Trả lời: ', indent))}</p>
              {layout.shortLines > 1 && <DotLines n={layout.shortLines - 1} dots={dotsToFill(layout, '', indent)} indent={`${indent}pt`} />}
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
  const sx = useSx();
  const common = useContext(AlignCtx);
  const groups = examGroups(questions);
  const starts = noteStarts(questions);
  const nums = questionNumbers(questions, layout.restartNumbering, layout.startNumber);
  const raw = questions.reduce((t, q) => t + q.points, 0);
  const scale = (p: number) => (raw > 0 && Math.abs(raw - totalPoints) > 0.001 ? Math.round((p / raw) * totalPoints * 100) / 100 : p);
  const onSheet = (key: PartKey | null) =>
    !!key && layout.answerSheet !== 'none' && (key === 'CHOICE' || (layout.sheetAllParts && (key === 'TRUE_FALSE' || key === 'SHORT')) || (key === 'ESSAY' && layout.answerSheet === 'separate'));
  const sheetHint = layout.answerSheet === 'separate' ? 'Học sinh làm bài trên phiếu trả lời.' : 'Học sinh ghi đáp án vào khung trả lời ở đầu đề.';
  return (
    <>
      {layout.answerSheet === 'top' && <AnswerSheet questions={questions} layout={layout} withEssay={false} />}
      {groups.map((g, gi) => {
        // Đề thường: "PHẦN I. TRẮC NGHIỆM… (3,0 điểm)"; đề theo mẫu: in đúng tên phần, có/không kèm điểm
        const title = g.kind ? `${groups.length > 1 ? `PHẦN ${g.roman}. ` : ''}${g.title}` : g.title;
        if (layout.paperStyle === 'worksheet')
          return (
            <div key={g.id}>
              {title && <WorksheetBar title={g.kind ? `DẠNG ${gi + 1}: ${g.title}` : title} count={g.questions.length} i={gi} edit={g.kind ? undefined : `S:${g.questions[0].id}`} />}
              {g.questions.map((q) => (
                <Fragment key={q.id}>
                  <SignAnchor at={`q:${q.id}`} />
                  <NoteBox q={q} at="above" start={starts.has(q.id)} />
                  {q.intro?.trim() && <WorksheetIntro text={q.intro.trim()} edit={`Q:${q.id}:intro`} />}
                  <div data-edit={`Q:${q.id}`} style={noteBelow(q, starts.has(q.id)) ? { pageBreakAfter: 'avoid' } : undefined}>
                    <QuestionBlock q={q} no={nums.get(q.id) ?? 0} layout={layout} start={starts.has(q.id)} />
                  </div>
                  {q.image?.wrap && <div style={{ clear: 'both' }} />}
                  <NoteBox q={q} at="below" start={starts.has(q.id)} />
                </Fragment>
              ))}
            </div>
          );
        const kind = groupKind(g);
        // Đề theo mẫu đã có lời dẫn riêng: chỉ nhắc làm trên phiếu khi phần không có đoạn dẫn
        const hint = g.kind ? (onSheet(kind) ? sheetHint : g.hint) : onSheet(kind) && !g.questions[0]?.intro?.trim() ? sheetHint : '';
        return (
          <div key={g.id} style={{ marginTop: '9pt' }}>
            {title && (
              <p style={{ ...S.p, fontWeight: 'bold', pageBreakAfter: 'avoid' }}>
                {g.kind ? title : <span data-edit={`S:${g.questions[0].id}`} style={sx(`S:${g.questions[0].id}`, true)}>{title}</span>}
                {layout.showPoints ? ` (${pt(scale(g.points))} điểm)` : ''}
              </p>
            )}
            {hint && <p style={{ ...S.p, fontStyle: 'italic', pageBreakAfter: 'avoid' }}>{hint}</p>}
            {g.questions.map((q) => (
              <Fragment key={q.id}>
                <SignAnchor at={`q:${q.id}`} />
                <NoteBox q={q} at="above" start={starts.has(q.id)} />
                {q.intro?.trim() && (
                  <p data-edit={`Q:${q.id}:intro`} style={{ ...S.p, marginTop: '6pt', whiteSpace: 'pre-wrap', ...common, ...sx(`Q:${q.id}:intro`) }}>
                    {q.intro.trim()}
                  </p>
                )}
                <div data-edit={`Q:${q.id}`} style={noteBelow(q, starts.has(q.id)) ? { pageBreakAfter: 'avoid' } : undefined}>
                  <QuestionBlock q={q} no={nums.get(q.id) ?? 0} layout={layout} start={starts.has(q.id)} />
                </div>
                {q.image?.wrap && <div style={{ clear: 'both' }} />}
                <NoteBox q={q} at="below" start={starts.has(q.id)} />
              </Fragment>
            ))}
          </div>
        );
      })}
      {layout.endText && (
        <p style={{ ...S.p, ...S.center, marginTop: '12pt', fontWeight: 'bold' }}>
          <span data-edit="L:endText" style={sx('L:endText', true)}>{layout.endText}</span>
        </p>
      )}
      {layout.numberLabel !== '' && (layout.infoSbd || layout.showProctors || layout.scoreStyle !== 'none') && (
        <p style={{ ...S.p, ...S.center, fontStyle: 'italic', fontSize: '0.85em' }}>(Giáo viên coi kiểm tra không giải thích gì thêm)</p>
      )}
      <SignAnchor at="end" />
      <SignSpace at="end" />
    </>
  );
}

function KeyPage({ versions, layout, totalPoints, title }: { versions: { code: number | null; questions: AssessmentQuestion[] }[]; layout: PaperLayout; totalPoints: number; title: string }) {
  const raw = versions[0]?.questions.reduce((t, q) => t + q.points, 0) ?? 0;
  const perRow = isNarrow(layout) ? 5 : 10;
  const conv = raw > 0 && Math.abs(raw - totalPoints) > 0.001 ? totalPoints / raw : 1;
  return (
    <div style={S.pageBreak}>
      <SignAnchor at="kt" />
      <TwoCells
        narrow={isNarrow(layout)}
        left={
            <>
              {layout.agency && <p style={{ ...S.p, textTransform: 'uppercase' }}>{layout.agency}</p>}
              <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.school}</p>
            </>
        }
        right={
            <>
              <p style={{ ...S.p, fontWeight: 'bold' }}>ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM</p>
              <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.examName}</p>
              <p style={S.p}>
                Môn: {layout.subject}
                {layout.gradeLabel ? ` – ${layout.gradeLabel}` : ''}
                {layout.schoolYear ? ` · Năm học ${layout.schoolYear}` : ''}
              </p>
            </>
        }
      />
      <p style={{ ...S.p, marginTop: '6pt', fontStyle: 'italic' }}>
        {title} · Thang điểm {totalPoints}
        {conv !== 1 ? ` (điểm từng câu đã quy đổi về thang ${totalPoints})` : ''}
      </p>
      {versions.map((v) => {
        const groups = examGroups(v.questions);
        const nums = questionNumbers(v.questions, layout.restartNumbering, layout.startNumber);
        return (
          <div key={v.code ?? 0} style={{ marginTop: '8pt' }}>
            {v.code !== null && <p style={{ ...S.p, fontWeight: 'bold', textDecoration: 'underline' }}>Mã đề {v.code}</p>}
            {groups.map((g) => {
              const choice = g.questions.filter((q) => q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE');
              const rest = g.questions.filter((q) => q.type !== 'SINGLE_CHOICE' && q.type !== 'MULTIPLE_CHOICE');
              const title = g.kind ? `${groups.length > 1 ? `Phần ${g.roman}. ` : ''}${g.title.charAt(0) + g.title.slice(1).toLowerCase()}` : g.title;
              return (
                <div key={g.id} style={{ marginTop: '4pt' }}>
                  <p style={{ ...S.p, fontWeight: 'bold', pageBreakAfter: 'avoid' }}>
                    {title || 'Đáp án'} ({pt(Math.round(g.points * conv * 100) / 100)} điểm)
                  </p>
                  {choice.length > 0 && (
                    <table style={S.table}>
                      <tbody>
                        {Array.from({ length: Math.ceil(choice.length / perRow) }, (_, r) => choice.slice(r * perRow, r * perRow + perRow)).map((row, ri) => (
                          <Fragment key={ri}>
                            <tr key={`n${ri}`}>
                              <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', width: '12%' }}>Câu</td>
                              {row.map((q) => (
                                <td key={q.id} style={{ ...S.bordered, ...S.center }}>
                                  {nums.get(q.id)}
                                </td>
                              ))}
                            </tr>
                            <tr key={`k${ri}`}>
                              <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', whiteSpace: 'nowrap' }}>Đáp án</td>
                              {row.map((q) => {
                                const key = q.type === 'SINGLE_CHOICE' ? (FIXED_KEY.test(q.options[q.answer] ?? '') ? q.options[q.answer] : L(q.answer)) : q.type === 'MULTIPLE_CHOICE' ? q.answers.map(L).join(',') : '';
                                return (
                                  <td key={q.id} style={{ ...S.bordered, ...S.center, fontWeight: 'bold', fontSize: key.length > 3 ? '0.8em' : undefined }}>
                                    {key}
                                  </td>
                                );
                              })}
                            </tr>
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {rest.length > 0 && (
                    <table style={{ ...S.table, marginTop: choice.length ? '4pt' : undefined }}>
                      <tbody>
                        <tr style={{ pageBreakAfter: 'avoid' }}>
                          <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', width: '10%' }}>Câu</td>
                          <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold' }}>{rest.every((q) => q.type === 'ESSAY') ? 'Nội dung / hướng dẫn chấm' : 'Đáp án'}</td>
                          <td style={{ ...S.bordered, ...S.center, fontWeight: 'bold', width: '11%' }}>Điểm</td>
                        </tr>
                        {rest.map((q) => (
                          <tr key={q.id}>
                            <td style={{ ...S.bordered, ...S.center }}>{nums.get(q.id)}</td>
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
        <div style={{ pageBreakInside: 'avoid' }}>
          {/* Word bỏ qua lề trên của bảng → chừa khoảng bằng một đoạn trống */}
          <p style={{ ...S.p, marginTop: '10pt' }}>&nbsp;</p>
          <SignAnchor at="ks" />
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
          <SignSpace at="ks" less={12} />
        </div>
      )}
    </div>
  );
}

// ───────────── Kiểu "phiếu bài tập": tiêu đề màu, thanh DẠNG n, đáp án & giải thích cuối phiếu ─────────────

const WS_NAVY = '#1f3a8a';
const WS_ORANGE = '#c2410c';
const WS_SERIF = '"Times New Roman", Times, serif';
/** Màu thanh tên phần: xanh – cam xen kẽ như phiếu mẫu */
const wsBar = (i: number) => (i % 2 ? WS_ORANGE : WS_NAVY);
/** Câu có sẵn chỗ trống trong đề (___, （ ）) thì viết ngay vào chỗ trống, không cần dòng kẻ */
const HAS_BLANK = /_{3,}|…{2,}|\.{4,}|[（(]\s{0,3}[）)]/;

function WorksheetHeader({ layout, code }: { layout: PaperLayout; code: number | null }) {
  const sx = useSx();
  const fields = [layout.infoName && ['Họ và tên', '……………………………………………………'], layout.infoClass && ['Lớp', '………………………'], layout.infoSbd && ['Số báo danh', '…………']].filter(Boolean) as [string, string][];
  return (
    <>
      {code !== null && <p style={{ ...S.p, textAlign: 'right', fontWeight: 'bold', color: WS_NAVY }}>Mã đề: {code}</p>}
      <p data-edit="L:examName" style={{ ...S.p, ...S.center, fontFamily: WS_SERIF, fontWeight: 'bold', fontSize: '1.6em', color: WS_NAVY, marginTop: '6pt', textTransform: 'uppercase', ...sx('L:examName') }}>
        {layout.examName}
      </p>
      {layout.subtitle && (
        <p data-edit="L:subtitle" style={{ ...S.p, ...S.center, fontFamily: WS_SERIF, fontWeight: 'bold', fontSize: '1.1em', color: WS_NAVY, textTransform: 'uppercase', ...sx('L:subtitle') }}>
          {layout.subtitle}
        </p>
      )}
      <table style={{ ...S.table, margin: '6pt 0 10pt' }}>
        <tbody>
          <tr>
            <td style={{ borderBottom: `2.5px solid ${WS_NAVY}`, height: '2pt', padding: 0, fontSize: '2pt', lineHeight: '2pt' }}>&nbsp;</td>
          </tr>
        </tbody>
      </table>
      {fields.length > 0 && isNarrow(layout) && (
        <table style={{ ...S.table, tableLayout: 'fixed', marginBottom: '8pt' }}>
          <tbody>
            {fields.map(([k, dots]) => (
              <tr key={k}>
                <td style={{ background: '#fdebd3', padding: '5pt 8pt', fontFamily: WS_SERIF, fontWeight: 'bold', color: WS_NAVY, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                  {k}: {dots}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {fields.length > 0 && !isNarrow(layout) && (
        <table style={{ ...S.table, tableLayout: 'fixed', marginBottom: '8pt' }}>
          <tbody>
            <tr>
              {fields.map(([k, dots], i) => (
                <td
                  key={k}
                  style={{
                    width: i === 0 ? `${fields.length > 1 ? 64 : 100}%` : undefined,
                    background: '#fdebd3',
                    padding: '9pt 12pt',
                    fontFamily: WS_SERIF,
                    fontWeight: 'bold',
                    color: WS_NAVY,
                    textAlign: i === 0 ? 'left' : 'right',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    borderRadius: i === 0 ? '6px 0 0 6px' : i === fields.length - 1 ? '0 6px 6px 0' : undefined,
                  }}
                >
                  {k}: {dots}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      )}
      {layout.note && (
        <p data-edit="L:note" style={{ ...S.p, ...S.center, fontFamily: WS_SERIF, fontStyle: 'italic', color: '#64748b', margin: '0 18pt 4pt', ...sx('L:note') }}>
          {layout.note}
        </p>
      )}
    </>
  );
}

function WorksheetBar({ title, count, i, edit }: { title: string; count: number; i: number; edit?: string }) {
  const sx = useSx();
  const label = /\(\s*\d+\s*CÂU\s*\)\s*$/i.test(title) ? title : `${title} (${count} CÂU)`;
  return (
    <table style={{ ...S.table, margin: '14pt 0 8pt', pageBreakAfter: 'avoid' }}>
      <tbody>
        <tr>
          <td data-edit={edit} style={{ background: wsBar(i), color: '#fff', padding: '8pt 11pt', fontFamily: WS_SERIF, fontSize: '1.08em', borderRadius: '5px', textTransform: 'uppercase', ...sx(edit) }}>
            {label}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Lời dẫn của phần trong phiếu bài tập: khung nền nhạt, viền trái cam; chữ trước dấu ":" in đậm */
function WorksheetIntro({ text, edit }: { text: string; edit?: string }) {
  const sx = useSx();
  const common = useContext(AlignCtx);
  const m = /^([^:\n]{2,40}):\s*([\s\S]*)$/.exec(text);
  return (
    <table style={{ ...S.table, margin: '2pt 0 8pt' }}>
      <tbody>
        <tr>
          <td style={{ width: '4px', background: WS_ORANGE, padding: 0 }} />
          <td data-edit={edit} style={{ background: '#f1f5f9', padding: '8pt 12pt', whiteSpace: 'pre-wrap', ...common, ...sx(edit) }}>
            {m ? (
              <>
                <b>{m[1]}:</b> {m[2]}
              </>
            ) : (
              text
            )}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Đáp án một câu để ghi trong phần "Đáp án tham khảo" */
function wsAnswer(q: AssessmentQuestion): string {
  switch (q.type) {
    case 'SINGLE_CHOICE':
      return FIXED_KEY.test(q.options[q.answer] ?? '') ? q.options[q.answer] : L(q.answer);
    case 'MULTIPLE_CHOICE':
      return q.answers.map(L).join(', ');
    case 'SHORT_ANSWER':
      return q.accepted.join(' / ');
    case 'FILL_BLANK':
      return parseBlanks(q.text)
        .answers.map((a, k) => `(${k + 1}) ${a.join(' / ')}`)
        .join('; ');
    case 'ESSAY':
      return q.guide?.trim() || '(Giáo viên chấm theo bài làm)';
    default:
      return answerKeyText(q);
  }
}

function WorksheetKey({ versions, layout }: { versions: { code: number | null; questions: AssessmentQuestion[] }[]; layout: PaperLayout }) {
  return (
    <table style={{ ...S.table, marginTop: '18pt', pageBreakInside: 'auto' }}>
      <tbody>
        <tr>
          <td style={{ width: '4px', background: WS_NAVY, padding: 0 }} />
          <td style={{ background: '#f8fafc', padding: '12pt 14pt' }}>
            <p style={{ ...S.p, fontFamily: WS_SERIF, fontWeight: 'bold', fontSize: '1.2em', color: WS_NAVY, marginBottom: '8pt' }}>ĐÁP ÁN THAM KHẢO &amp; GIẢI THÍCH CHI TIẾT</p>
            {versions.map((v) => {
              const nums = questionNumbers(v.questions, layout.restartNumbering, layout.startNumber);
              return (
                <div key={v.code ?? 0}>
                  {v.code !== null && <p style={{ ...S.p, fontWeight: 'bold', textDecoration: 'underline' }}>Mã đề {v.code}</p>}
                  {examGroups(v.questions).map((g) => {
                    const items = g.questions.map((q) => {
                      const ex = q.explain?.trim();
                      return `${nums.get(q.id)}. ${wsAnswer(q)}${ex ? ` (${ex})` : ''}`;
                    });
                    // Đáp án ngắn (chọn đáp án, điền từ) ghi liền một dòng "1. 接 | 2. 介绍 | …"; câu viết ghi từng dòng
                    const inline = g.questions.every((q) => q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE' || (q.type === 'SHORT_ANSWER' && wsAnswer(q).length <= 10));
                    const head = (g.title.split(':')[0] || g.title).trim();
                    return (
                      <div key={g.id} style={{ marginBottom: '6pt' }}>
                        {inline ? (
                          <p style={S.p}>
                            <b>{head}:</b> {items.join(' | ')}
                          </p>
                        ) : (
                          <>
                            <p style={{ ...S.p, fontWeight: 'bold' }}>{head}:</p>
                            {items.map((t, i) => (
                              <p key={i} style={{ ...S.p, margin: '0 0 1pt' }}>
                                {t}
                              </p>
                            ))}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function SheetHeader({ layout, code }: { layout: PaperLayout; code: number | null }) {
  return (
    <TwoCells
      narrow={isNarrow(layout)}
      left={
          <>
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
          </>
      }
      right={
          <>
            <p style={{ ...S.p, fontWeight: 'bold', fontSize: '1.15em' }}>PHIẾU TRẢ LỜI</p>
            <p style={{ ...S.p, fontWeight: 'bold', textTransform: 'uppercase' }}>{layout.examName}</p>
            <p style={S.p}>
              Môn: {layout.subject}
              {layout.gradeLabel ? ` – ${layout.gradeLabel}` : ''}
              {layout.schoolYear ? ` · Năm học ${layout.schoolYear}` : ''}
            </p>
          </>
      }
    />
  );
}

/** Toàn bộ nội dung in: các mã đề (mỗi mã bắt đầu trang mới) + trang đáp án. */
export function ExamSheet({ seed, title, questions, layout: saved, totalPoints, pageWrap, selectedSign }: { seed: string; title: string; questions: AssessmentQuestion[]; layout: PaperLayout; totalPoints: number; /** `wide`: tờ này không chia cột (phiếu tô HSK) */ pageWrap?: (node: ReactNode, key: string, wide?: boolean, code?: number | null) => ReactNode; selectedSign?: string }) {
  // API bản cũ trả bố cục thiếu định dạng chung → dùng mặc định
  const layout = { ...QUESTION_FORMAT_DEFAULTS, ...saved };
  // Mã đề đã lưu (theo lựa chọn in) hoặc trộn tự động: từ 2 mã trở lên luôn in ô mã đề
  const versions = printVersions(questions, layout, seed);
  const wrap = pageWrap ?? ((n: ReactNode) => n);
  const separate = layout.answerSheet === 'separate';
  const ws = layout.paperStyle === 'worksheet';
  // Phiếu bài tập: thân chữ không chân như phiếu mẫu; giữ màu nền khi in
  const page: CSSProperties = ws ? { ...S.page(layout.fontSize), fontFamily: 'Arial, "Microsoft YaHei", "PingFang SC", sans-serif', lineHeight: 1.5, color: '#1f2937', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } : S.page(layout.fontSize);
  const signs = layout.signatures ?? [];
  // Câu làm mốc không còn trong mã đề này (đã xoá / thay câu khác) → chữ ký về cuối đề, không biến mất
  const signsOf = (qs: AssessmentQuestion[]) => {
    const has = new Set(qs.map((q) => `q:${q.id}`));
    return signs.map((s) => (s.at.startsWith('q:') && !has.has(s.at) ? { ...s, at: 'end', y: 4 } : s));
  };
  return (
    <RunsCtx.Provider value={layout.noteRuns ?? NO_RUNS}>
    <StylesCtx.Provider value={layout.styles ?? NO_STYLES}>
    <ColCtx.Provider value={colWidth(layout)}>
    <AlignCtx.Provider value={alignCss(layout.questionAlign)}>
    <div style={layout.lineSpacing ? { ...page, lineHeight: layout.lineSpacing } : page}>
      {versions.map((v, i) => (
        <Fragment key={i}>
          {wrap(
            <SignCtx.Provider value={{ list: signsOf(v.questions), selected: selectedSign }}>
            <div style={i > 0 ? S.pageBreak : undefined}>
              <SignAnchor at="top" />
              {ws ? (
                <WorksheetHeader layout={layout} code={v.code} />
              ) : (
                <>
                  <Header layout={layout} code={v.code} totalPoints={totalPoints} />
                  {/* Phiếu tờ riêng: đề chỉ còn dòng họ tên; khung điểm, chữ ký giám thị chuyển sang phiếu */}
                  <StudentBox layout={layout} withScore={!separate} withProctors={!separate} />
                </>
              )}
              <ExamBody questions={v.questions} layout={layout} totalPoints={totalPoints} />
              {/* Phiếu bài tập: đáp án & giải thích nối ngay cuối phiếu (mỗi mã đề một khung) */}
              {ws && layout.includeKey && <WorksheetKey versions={[v]} layout={layout} />}
            </div>
            </SignCtx.Provider>,
            `v${i}`,
            false,
            v.code,
          )}
          {separate &&
            wrap(
              <div style={S.pageBreak}>
                {layout.sheetStyle === 'hsk' ? (
                  <HskAnswerCard questions={v.questions} layout={layout} code={v.code} />
                ) : (
                  <>
                    <SheetHeader layout={layout} code={v.code} />
                    <StudentBox layout={layout} />
                    <AnswerSheet questions={v.questions} layout={layout} withEssay />
                  </>
                )}
              </div>,
              `s${i}`,
              layout.sheetStyle === 'hsk',
              v.code,
            )}
        </Fragment>
      ))}
      {!ws && layout.includeKey && questions.length > 0 && wrap(<SignCtx.Provider value={{ list: signs, selected: selectedSign }}><KeyPage versions={versions} layout={layout} totalPoints={totalPoints} title={title} /></SignCtx.Provider>, 'key')}
    </div>
    </AlignCtx.Provider>
    </ColCtx.Provider>
    </StylesCtx.Provider>
    </RunsCtx.Provider>
  );
}

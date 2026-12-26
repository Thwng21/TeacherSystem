import { OMR_NUM_CHARS, OMR_R, paperGeometry, type AnswerSheet, type AssessmentQuestion, type OmrSheet, type PaperLayout } from '@teacheros/shared';
import type { AssignmentDetail } from '@/types/assessment';
import type { ScanRow } from './api';
import type { BoardPage } from './draw-board';
import { ExamSheet } from './exam-sheet';
import { OmrSheetSvg } from './omr-print-page';
import { canPage, ColumnPaper, formatCss } from './paper-pages';
import { fmtScore } from './shared-ui';

/** Tờ đề để chiếu: đúng khổ giấy, số cột đã chọn; không kèm đáp án, đúng mã đề của học sinh (nếu có). */
export function examPage(a: AssignmentDetail, layout: PaperLayout, only?: { code: number | null; questions: AssessmentQuestion[] }): BoardPage {
  // Trình duyệt không chia trang được thì chiếu một trang dài như A4 dọc
  const paged = canPage();
  const l: PaperLayout = {
    ...layout,
    includeKey: false,
    signatures: [],
    pageFormat: paged ? layout.pageFormat : 'a4p1',
    ...(only ? { codes: [], printCodes: [], versions: 1, showCode: only.code !== null, firstCode: only.code ?? layout.firstCode } : null),
  };
  const g = paperGeometry(l);
  return {
    // Đổi khổ giấy thì chữ nằm chỗ khác, nét vẽ cũ không còn đúng chỗ
    key: `de:${a.id}:${only?.code ?? 'all'}:${g.key}`,
    label: only?.code ? `Đề mã ${only.code}` : 'Tờ đề',
    width: Math.round((g.w * 96) / 25.4),
    sheet: paged ? g : undefined,
    node: (
      <>
        {paged && <style>{formatCss(l, 'preview')}</style>}
        <ExamSheet
          seed={a.id}
          title={a.title}
          questions={only?.questions ?? a.questions}
          layout={l}
          totalPoints={a.totalPoints}
          pageWrap={(n, k, wide, code) =>
            paged ? (
              <ColumnPaper key={k} layout={l} wide={!!wide} code={code}>
                {n}
              </ColumnPaper>
            ) : (
              <div key={k} className="board-paper" style={{ padding: '15mm 16mm' }}>
                {n}
              </div>
            )
          }
        />
      </>
    ),
  };
}

/** Các ô học sinh đã tô, dựng lại từ câu trả lời đã lưu (dạng "nhóm=giá trị" như OmrSheetSvg). */
export function marksOf(sheet: OmrSheet, code: number | null, answers: AnswerSheet): Set<string> {
  const m = sheet.map.find((x) => x.code === code) ?? sheet.map[0];
  const out = new Set<string>();
  m.ids.forEach((id, i) => {
    const v = answers[id];
    const k = sheet.slots[i].kind;
    if (k === 'choice') for (const n of Array.isArray(v) ? v : [v]) if (typeof n === 'number') out.add(`q${i}=${n}`);
    if (k === 'tf' && Array.isArray(v)) v.forEach((b, s) => typeof b === 'boolean' && out.add(`t${i}.${s}=${b ? 1 : 0}`));
    if (k === 'num' && typeof v === 'string') [...v.replace('.', ',')].forEach((ch, c) => out.add(`n${i}.${c}=${(OMR_NUM_CHARS as readonly string[]).indexOf(ch)}`));
  });
  return out;
}

/** Vòng xanh ô tô đúng, vòng đỏ ô tô sai, nét đứt ở đáp án đúng bị bỏ qua. */
function Rings({ sheet, code, marks }: { sheet: OmrSheet; code: number | null; marks: Set<string> }) {
  const m = sheet.map.find((x) => x.code === code) ?? sheet.map[0];
  return (
    <g fill="none" strokeWidth={0.8}>
      {sheet.bubbles.map((b, i) => {
        const slot = Number(/^[qt](\d+)/.exec(b.g)?.[1] ?? -1);
        const q = slot < 0 ? undefined : m.questions.find((x) => x.id === m.ids[slot]);
        if (!q) return null;
        const on = marks.has(`${b.g}=${b.v}`);
        const right =
          q.type === 'SINGLE_CHOICE' ? q.answer === b.v : q.type === 'MULTIPLE_CHOICE' ? q.answers.includes(b.v) : q.type === 'TRUE_FALSE' ? q.statements[Number(b.g.split('.')[1])]?.answer === (b.v === 1) : false;
        if (!on && !right) return null;
        return <circle key={i} cx={b.x} cy={b.y} r={OMR_R + 0.6} stroke={right ? '#15803d' : '#dc2626'} strokeDasharray={on ? undefined : '1.1 0.8'} />;
      })}
    </g>
  );
}

/** Trang chiếu của một học sinh: ảnh chụp nếu còn trong phiên quét, không thì dựng lại phiếu từ câu trả lời đã lưu. */
export function studentPages(a: AssignmentDetail, sheet: OmrSheet, row: ScanRow, className: string, number: string | undefined, photo: string | undefined): BoardPage[] {
  if (!row.scan) return [];
  const { code, answers } = row.scan;
  const m = sheet.map.find((x) => x.code === code) ?? sheet.map[0];
  const marks = marksOf(sheet, code, answers);
  return [
    ...(photo ? [photoPage(photo, `${a.id}:${row.studentId}`, row.fullName)] : []),
    {
      key: `phieu:${a.id}:${row.studentId}`,
      label: photo ? 'Phiếu đã chấm' : `${row.fullName}: ${fmtScore(row.score)} điểm`,
      width: 1000,
      node: (
        <OmrSheetSvg sheet={sheet} title={a.title} name={row.fullName} className={className} number={number} code={code} marks={marks}>
          <Rings sheet={sheet} code={code} marks={marks} />
        </OmrSheetSvg>
      ),
    },
    examPage(a, a.paperLayout, { code: m.code, questions: m.questions }),
  ];
}

export function photoPage(photo: string, key: string, name: string): BoardPage {
  return {
    key: `anh:${key}`,
    label: name ? `Ảnh bài của ${name}` : 'Ảnh phiếu',
    width: 1000,
    // eslint-disable-next-line @next/next/no-img-element
    node: <img src={photo} alt="Ảnh phiếu đã quét" draggable={false} className="block h-auto w-full" />,
  };
}

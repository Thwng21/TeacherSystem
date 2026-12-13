import { QUESTION_TYPE_INFO, type AssessmentQuestion, type AssessmentQuestionType } from '@teacheros/shared';
import { difficultyOf, itemStats, pct } from './analytics-math';

/** Điểm một câu đã chấm (cùng dạng `OnlineResult.items` của bài trực tuyến). */
export interface ResultItem {
  auto: number | null;
  correct: boolean | null;
  max: number;
  manual?: number | null;
}
export interface OnlineResultLike {
  answers?: Record<string, unknown>;
  items?: Record<string, ResultItem>;
  absent?: boolean;
}

const gotOf = (it: ResultItem | undefined) => (it ? (it.manual ?? it.auto) : null);

const isBlankAnswer = (ans: unknown) =>
  ans === undefined || ans === null || ans === '' || (Array.isArray(ans) && (!ans.length || ans.every((x) => x === null || x === undefined || String(x).trim() === '')));

/**
 * Phân tích từng câu hỏi của một bài trực tuyến từ các lượt làm chính thức.
 *  - p (độ khó): tỉ lệ điểm đạt trung bình của câu; D (độ phân biệt): nhóm 27% tổng điểm cao − nhóm 27% thấp.
 *  - Trắc nghiệm: số em chọn từng phương án (phân tích phương án nhiễu).
 *  - Đúng/Sai: tỉ lệ đúng từng ý. Trả lời ngắn / điền khuyết: các câu trả lời sai hay gặp.
 */
export function analyzeItems(questions: AssessmentQuestion[], results: OnlineResultLike[]) {
  const answered = results.filter((r) => r.items && Object.keys(r.items).length);
  // Tổng điểm thô của từng lượt (dùng xếp nhóm cao/thấp) — chỉ tính các câu đã có điểm
  const totals = answered.map((r) => Object.values(r.items!).reduce((t, it) => t + (gotOf(it) ?? 0), 0));

  const items = questions.map((q, idx) => {
    const data: { total: number; ratio: number }[] = [];
    let correct = 0;
    let partial = 0;
    let wrong = 0;
    let blank = 0;
    let pending = 0;
    let pointsSum = 0;
    const optionCounts = 'options' in q ? new Array<number>(q.options.length).fill(0) : null;
    const tf = q.type === 'TRUE_FALSE' ? q.statements.map(() => ({ right: 0, total: 0 })) : null;
    const textAnswers = new Map<string, number>();
    answered.forEach((r, ri) => {
      const it = r.items![q.id];
      if (!it) return;
      const ans = r.answers?.[q.id];
      const got = gotOf(it);
      if (got === null || got === undefined) {
        pending++;
        return;
      }
      const ratio = it.max > 0 ? Math.max(0, Math.min(1, got / it.max)) : 0;
      const blankAns = isBlankAnswer(ans);
      data.push({ total: totals[ri], ratio });
      pointsSum += got;
      if (blankAns) blank++;
      else if (ratio >= 0.999) correct++;
      else if (ratio > 0) partial++;
      else wrong++;
      if (optionCounts) {
        if (typeof ans === 'number' && ans >= 0 && ans < optionCounts.length) optionCounts[ans]++;
        else if (Array.isArray(ans)) for (const x of new Set(ans)) if (typeof x === 'number' && x >= 0 && x < optionCounts.length) optionCounts[x]++;
      }
      if (tf && q.type === 'TRUE_FALSE' && Array.isArray(ans))
        q.statements.forEach((st, i) => {
          const v = ans[i];
          if (typeof v !== 'boolean') return;
          tf[i].total++;
          if (v === st.answer) tf[i].right++;
        });
      if ((q.type === 'SHORT_ANSWER' || q.type === 'FILL_BLANK') && !blankAns && ratio < 0.999) {
        const key = (Array.isArray(ans) ? ans.map((x) => String(x ?? '').trim()).join(' | ') : String(ans).trim()).slice(0, 80).toLowerCase();
        if (key) textAnswers.set(key, (textAnswers.get(key) ?? 0) + 1);
      }
    });
    const { p, d } = itemStats(data);
    const n = data.length;
    return {
      index: idx + 1,
      id: q.id,
      type: q.type,
      typeLabel: QUESTION_TYPE_INFO[q.type]?.short ?? q.type,
      prompt: String(q.prompt ?? '').replace(/\s+/g, ' ').slice(0, 240),
      points: q.points,
      responses: n,
      pending,
      avgPoints: n ? Math.round((pointsSum / n) * 100) / 100 : null,
      p,
      d,
      difficulty: difficultyOf(p),
      correct,
      partial,
      wrong,
      blank,
      options:
        optionCounts && 'options' in q
          ? q.options.map((text, i) => ({
              label: String.fromCharCode(65 + i),
              text: String(text).slice(0, 120),
              count: optionCounts[i],
              rate: pct(optionCounts[i], n),
              correct: q.type === 'SINGLE_CHOICE' ? q.answer === i : q.type === 'MULTIPLE_CHOICE' ? q.answers.includes(i) : false,
            }))
          : null,
      statements: tf && q.type === 'TRUE_FALSE' ? q.statements.map((st, i) => ({ label: String.fromCharCode(97 + i), text: st.text.slice(0, 120), answer: st.answer, rightRate: pct(tf[i].right, tf[i].total) })) : null,
      commonWrong: [...textAnswers.entries()]
        .sort((x, y) => y[1] - x[1])
        .slice(0, 5)
        .map(([answer, count]) => ({ answer, count })),
    };
  });

  const types = [...new Set(items.map((i) => i.type))].map((t) => {
    const its = items.filter((i) => i.type === t && i.p !== null);
    return {
      type: t,
      label: QUESTION_TYPE_INFO[t as AssessmentQuestionType]?.name ?? t,
      count: items.filter((i) => i.type === t).length,
      p: its.length ? Math.round((its.reduce((s, i) => s + i.p!, 0) / its.length) * 100) / 100 : null,
    };
  });
  return { items, types, answered: answered.length };
}

export type ItemAnalysis = ReturnType<typeof analyzeItems>['items'][number];

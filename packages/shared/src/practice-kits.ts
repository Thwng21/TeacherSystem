/**
 * Bộ bài thực hành soạn sẵn theo từng bài của chương trình Tin học (bộ sách “Kết nối tri thức với cuộc sống”).
 * Mỗi bài: các nhiệm vụ từ cơ bản → vận dụng → mở rộng, mỗi nhiệm vụ có các bước làm cụ thể,
 * phần thầy/cô cần chuẩn bị, sản phẩm học sinh nộp và rubric chấm (tổng 10 điểm).
 *
 * Giáo viên bấm “Giao” → hệ thống tạo bài thực hành (bản sao của thầy/cô) và giao cho lớp; có thể sửa trước khi giao.
 * Nội dung bám theo SGK nhưng do TeacherOS biên soạn — thầy/cô đối chiếu với phân phối chương trình của trường.
 */
import { LIB_LESSONS } from './library-catalog';
import type { PracticeStep, RubricCriterion } from './practice';

export interface KitTask {
  title: string;
  /** Các bước làm, viết cho học sinh đọc và làm theo */
  steps: string[];
  /** Mẹo / lưu ý thường gặp */
  tip?: string;
}

export interface PracticeKit {
  /** khoá cố định: `${lessonSlug}` (hoặc thêm hậu tố khi một bài có nhiều phiếu) */
  key: string;
  lessonSlug: string;
  grade: number;
  /** Tên phiếu thực hành */
  title: string;
  /** Công cụ: Scratch, Word, Excel, PowerPoint, Internet, Python… */
  platform: string;
  /** Thời lượng gợi ý (phút) */
  minutes: number;
  /** 1 làm quen … 5 sáng tạo */
  level: number;
  objectives: string;
  /** Thầy/cô chuẩn bị trước giờ học */
  prepare: string;
  tasks: KitTask[];
  /** Học sinh nộp gì, đặt tên thế nào */
  submit: string;
  rubric: RubricCriterion[];
}

/** Dạng rút gọn để viết dữ liệu: [tiêu đề, các bước, mẹo?] */
export type TaskRow = [title: string, steps: string[], tip?: string];

export function kit(
  lessonSlug: string,
  meta: { title: string; platform: string; minutes?: number; level?: number; objectives: string; prepare: string; submit: string; suffix?: string },
  tasks: TaskRow[],
  rubric: [criterion: string, points: number][],
): PracticeKit {
  const m = /^tin(\d+)-/.exec(lessonSlug);
  return {
    key: meta.suffix ? `${lessonSlug}-${meta.suffix}` : lessonSlug,
    lessonSlug,
    grade: m ? Number(m[1]) : 0,
    title: meta.title,
    platform: meta.platform,
    minutes: meta.minutes ?? 45,
    level: meta.level ?? 2,
    objectives: meta.objectives,
    prepare: meta.prepare,
    submit: meta.submit,
    tasks: tasks.map(([title, steps, tip]) => ({ title, steps, tip })),
    rubric: rubric.map(([criterion, points]) => ({ criterion, points })),
  };
}

/**
 * Chuyển phiếu thành các bước của bài thực hành: mỗi nhiệm vụ là một bước (học sinh đánh dấu đã xong),
 * hướng dẫn gồm các thao tác đánh số + mẹo; bước cuối là cách nộp bài.
 */
export function kitToPractice(k: PracticeKit): { title: string; platform: string; level: number; objectives: string; steps: PracticeStep[]; rubric: RubricCriterion[] } {
  const steps: PracticeStep[] = k.tasks.map((t, i) => ({
    title: `Nhiệm vụ ${i + 1}: ${t.title}`,
    instruction: [...t.steps.map((s, j) => `${j + 1}. ${s}`), ...(t.tip ? [`💡 ${t.tip}`] : [])].join('\n'),
  }));
  steps.push({ title: 'Nộp bài', instruction: k.submit });
  return {
    title: k.title,
    platform: k.platform,
    level: k.level,
    objectives: `${k.objectives}\nThời lượng gợi ý: ${k.minutes} phút.`,
    steps,
    rubric: k.rubric,
  };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Tìm bài trong danh mục khớp với tên bài trong phân phối chương trình / thời khóa biểu của giáo viên.
 * Ưu tiên số bài ("Bài 12", "Bài 8a"), sau đó so khớp từ trong tên bài.
 */
export function matchLessonSlug(grade: number, title: string | null | undefined): string | null {
  if (!title || !grade) return null;
  const list = LIB_LESSONS.filter((l) => l.grade === grade);
  const t = norm(title);
  const no = /\bbai\s*(\d+\s*[ab]?)\b/.exec(t)?.[1]?.replace(/\s+/g, '');
  if (no) {
    const exact = list.find((l) => l.no.toLowerCase() === no);
    if (exact) return exact.slug;
    const num = list.find((l) => l.no.replace(/[ab]$/i, '') === no.replace(/[ab]$/, ''));
    if (num) return num.slug;
  }
  const words = new Set(t.split(' ').filter((w) => w.length > 1 && !['bai', 'thuc', 'hanh', 'tiet', 'va', 'cac', 'cua', 'trong'].includes(w)));
  let best: { slug: string; score: number } | null = null;
  for (const l of list) {
    const lw = norm(l.title).split(' ').filter((w) => w.length > 1);
    const hit = lw.filter((w) => words.has(w)).length;
    const score = lw.length ? hit / lw.length : 0;
    if (hit >= 2 && score >= 0.5 && (!best || score > best.score)) best = { slug: l.slug, score };
  }
  return best?.slug ?? null;
}

/** Tổng điểm rubric của phiếu (luôn 10 với dữ liệu chuẩn). */
export const kitTotal = (k: PracticeKit) => Math.round(k.rubric.reduce((t, r) => t + r.points, 0) * 100) / 100;

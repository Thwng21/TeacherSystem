'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Copy, Cpu, ListChecks, Code2 } from 'lucide-react';
import { toast } from 'sonner';
import { getAlgoSim, LIB_LESSONS, LIB_TOPICS, type LibLesson, type LibSample, type LibTopic } from '@teacheros/shared';
import { SectionRule } from '@/components/ui/page';
import { cn } from '@/lib/cn';
import { AlgoSimulator } from './algo-simulator';

export const TOPIC_TINT: Record<LibTopic, string> = {
  A: 'bg-sky-100 text-sky-600 border-sky-600/25',
  B: 'bg-teal-100 text-teal-600 border-teal-600/25',
  C: 'bg-amber-100 text-amber-600 border-amber-600/25',
  D: 'bg-rose-100 text-rose-600 border-rose-600/25',
  E: 'bg-grape-100 text-grape-600 border-grape-600/25',
  F: 'bg-coral-100 text-coral-600 border-coral-600/25',
  G: 'bg-leaf-100 text-leaf-600 border-leaf-600/25',
};

export const GRADE_TINT = ['bg-sun-500', 'bg-sky-600', 'bg-coral-600', 'bg-leaf-600', 'bg-grape-600', 'bg-teal-600', 'bg-rose-600', 'bg-amber-600', 'bg-navy-700', 'bg-chalk-700'];
export const gradeTint = (g: number) => GRADE_TINT[(g - 3) % GRADE_TINT.length];

export function TopicChip({ topic, full = false, className }: { topic: LibTopic; full?: boolean; className?: string }) {
  return (
    <span title={LIB_TOPICS[topic]} className={cn('inline-flex max-w-full items-center gap-1 truncate rounded-xs border px-1.5 py-px text-[11.5px] font-semibold leading-5', TOPIC_TINT[topic], className)}>
      Chủ đề {topic}
      {full && <span className="truncate font-normal">· {LIB_TOPICS[topic]}</span>}
    </span>
  );
}

export const lessonLabel = (l: LibLesson) => `Tin học ${l.grade}${l.no ? ` · Bài ${l.no}` : ''}`;

function SampleCode({ sample }: { sample: LibSample }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sample.code);
      toast.success('Đã sao chép code mẫu');
    } catch {
      toast.error('Không sao chép được — hãy bôi đen và Ctrl+C');
    }
  };
  return (
    <div className={cn('grid gap-3', sample.lang === 'html' && 'lg:grid-cols-2')}>
      <div className="min-w-0 overflow-hidden rounded-sm bg-[#1f2430] text-ivory-50">
        <div className="flex items-center border-b border-white/10 px-3 py-1.5 text-[12px] text-ivory-50/70">
          <span className="font-semibold uppercase text-sun-500">{sample.lang}</span>
          <button type="button" onClick={copy} className="ml-auto inline-flex items-center gap-1 rounded-xs px-1.5 py-0.5 hover:bg-white/10">
            <Copy aria-hidden className="size-3.5" /> Sao chép
          </button>
        </div>
        <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-6">
          <code>{sample.code}</code>
        </pre>
      </div>
      {sample.lang === 'html' && (
        <div className="min-w-0 overflow-hidden rounded-sm border border-ivory-300 bg-white">
          <p className="border-b border-ivory-200 bg-ivory-50 px-3 py-1.5 text-[12px] font-semibold text-muted">Kết quả hiển thị trên trình duyệt</p>
          {/* sandbox rỗng: không chạy script, không truy cập trang chủ */}
          <iframe title="Kết quả trang web mẫu" sandbox="" srcDoc={sample.code} className="h-56 w-full bg-white" />
        </div>
      )}
    </div>
  );
}

/** Nội dung một bài trong danh mục: nhiệm vụ, mô phỏng thuật toán, code mẫu, bài liên quan. */
export function LessonContent({ lesson, linkBase, showRelated = true }: { lesson: LibLesson; linkBase?: string; showRelated?: boolean }) {
  const [simId, setSimId] = useState(lesson.sims[0] ?? null);
  const sim = simId ? getAlgoSim(simId) : undefined;
  const related = showRelated ? LIB_LESSONS.filter((l) => l.slug !== lesson.slug && l.sims.some((s) => lesson.sims.includes(s))) : [];

  return (
    <div className="space-y-8">
      <section>
        <SectionRule title={<span className="inline-flex items-center gap-1.5"><ListChecks aria-hidden className="size-4 text-leaf-600" /> Nhiệm vụ cho học sinh</span>} />
        <ol className="space-y-2">
          {lesson.tasks.map((t, i) => (
            <li key={i} className="flex gap-3 rounded-sm border border-ivory-300 bg-white px-4 py-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-leaf-100 text-[13px] font-bold text-leaf-600">{i + 1}</span>
              <span className="min-w-0 break-words pt-0.5 text-[14.5px]">{t}</span>
            </li>
          ))}
        </ol>
      </section>

      {lesson.sims.length > 0 && (
        <section>
          <SectionRule title={<span className="inline-flex items-center gap-1.5"><Cpu aria-hidden className="size-4 text-coral-600" /> Mô phỏng thuật toán — chạy từng bước</span>} />
          {lesson.sims.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Chọn thuật toán">
              {lesson.sims.map((id) => {
                const s = getAlgoSim(id);
                if (!s) return null;
                const on = id === simId;
                return (
                  <button key={id} type="button" role="tab" aria-selected={on} onClick={() => setSimId(id)} className={cn('rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors', on ? 'border-coral-600 bg-coral-600 text-white' : 'border-ivory-300 bg-white hover:border-coral-600')}>
                    {s.title}
                  </button>
                );
              })}
            </div>
          )}
          {sim && <AlgoSimulator key={sim.id} sim={sim} />}
        </section>
      )}

      {lesson.sample && (
        <section>
          <SectionRule title={<span className="inline-flex items-center gap-1.5"><Code2 aria-hidden className="size-4 text-grape-600" /> Code mẫu</span>} />
          <SampleCode sample={lesson.sample} />
        </section>
      )}

      {related.length > 0 && linkBase && (
        <section>
          <SectionRule title="Cùng thuật toán ở lớp khác" aside={`${related.length} bài`} />
          <ul className="grid gap-2 sm:grid-cols-2">
            {related.map((l) => (
              <li key={l.slug}>
                <Link href={`${linkBase}/${l.slug}`} className="flex min-w-0 items-center gap-3 rounded-sm border border-ivory-300 bg-white px-3 py-2 hover:border-navy-300">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg text-[13px] font-bold text-white', gradeTint(l.grade))}>{l.grade}</span>
                  <span className="min-w-0">
                    <span className="block text-[12px] text-muted">{lessonLabel(l)} · HK{l.term}</span>
                    <span className="block truncate font-medium text-navy-900">{l.title}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

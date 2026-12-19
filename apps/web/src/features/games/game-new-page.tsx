'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO, GAME_TEMPLATES, type GameTemplate } from '@teacheros/shared';
import { Field, Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { ListSkeleton } from '@/components/ui/states';
import { ClassTargetPicker, flattenPicks, type StudentPicks } from '@/features/assignments/class-target';
import { localToIso } from '@/features/assignments/shared-ui';
import { useClasses } from '@/features/classes/api';
import { api, ApiError } from '@/lib/api-client';
import { gameKeys, useCreateGame } from './api';
import { GameForm } from './game-form';
import { TemplateGallery } from './games-list-page';
import { emptyData } from './templates';

/** Lỗi khi máy chủ chưa cập nhật (chưa biết mẫu trò chơi mới) → nói rõ cho thầy cô. */
function saveError(e: unknown) {
  if (e instanceof ApiError && /Mẫu trò chơi không hợp lệ/.test(e.message))
    return 'Máy chủ chưa được cập nhật nên chưa nhận mẫu trò chơi này. Cần cập nhật (deploy) máy chủ API rồi lưu lại.';
  return e instanceof ApiError ? e.message : 'Không lưu được trò chơi';
}

export function GameNewPage() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('template');
  const template = GAME_TEMPLATES.includes(raw as GameTemplate) ? (raw as GameTemplate) : null;
  const create = useCreateGame();
  const qc = useQueryClient();
  const classes = useClasses();
  const available = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent);
  const [picked, setPicked] = useState<string[]>([]);
  const [students, setStudents] = useState<StudentPicks>({});
  const [due, setDue] = useState('');
  const [allowLate, setAllowLate] = useState(true);
  const [assigning, setAssigning] = useState(false);

  if (!template) {
    return (
      <div>
        <PageHeader eyebrow="Trò chơi học tập" title="Chọn mẫu trò chơi" />
        <div className="mt-6">
          <TemplateGallery />
        </div>
      </div>
    );
  }

  const info = GAME_TEMPLATE_INFO[template];
  const nameOf = (id: string) => available.find((c) => c.id === id)?.name ?? '';
  const assignBlock = (
    <section className="rounded-sm border border-ivory-300 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2">
        <h2 className="font-serif text-[19px] font-semibold text-navy-900">Giao luôn cho lớp</h2>
        <span className="text-[12.5px] text-muted">Không bắt buộc — bỏ trống thì lưu nháp, giao sau ở thẻ “Giao cho lớp”.</span>
      </div>
      {classes.isPending ? (
        <ListSkeleton rows={2} />
      ) : available.length === 0 ? (
        <p className="text-sm text-muted">Chưa có lớp nào trong năm học hiện tại.</p>
      ) : (
        <div className="space-y-4">
          <ClassTargetPicker classes={available} picked={picked} onPicked={setPicked} students={students} onStudents={setStudents} />
          {picked.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Hạn chơi" hint="Trống = không đặt hạn.">
                {(p) => <Input {...p} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />}
              </Field>
              <label className="flex items-center gap-2 self-center text-sm">
                <input type="checkbox" className="size-4 accent-navy-700" checked={allowLate} onChange={(e) => setAllowLate(e.target.checked)} /> Vẫn cho chơi sau hạn (đánh dấu trễ)
              </label>
            </div>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/games" className="hover:underline">
            Trò chơi học tập
          </Link>
        }
        title={`Tạo trò chơi: ${info.name}`}
        description={info.tagline}
      />
      <div className="mt-6">
        <GameForm
          key={template}
          template={template}
          showSample
          initial={{ title: '', description: '', data: emptyData(template), maxAttempts: 0, showAnswers: true }}
          saving={create.isPending || assigning}
          submitLabel={picked.length ? `Lưu và giao cho ${picked.length} lớp` : 'Lưu trò chơi'}
          below={assignBlock}
          onSubmit={async (v) => {
            // Kiểm tra lựa chọn học sinh trước khi tạo, để không tạo xong rồi mới báo lỗi
            const studentIds = flattenPicks(picked, students, nameOf);
            if (!studentIds) return;
            let id: string;
            try {
              const g = await create.mutateAsync({ ...v, description: v.description || undefined, template });
              id = g.id;
            } catch (e) {
              toast.error(saveError(e));
              return;
            }
            if (!picked.length) {
              toast.success('Đã lưu. Giờ thầy cô có thể giao trò chơi cho lớp.');
              router.push(`/teacher/games/${id}?tab=assign`);
              return;
            }
            setAssigning(true);
            try {
              await api(`/games/${id}/assign`, { method: 'POST', body: { classIds: picked, ...(studentIds.length ? { studentIds } : {}), dueAt: localToIso(due), allowLate } });
              void qc.invalidateQueries({ queryKey: gameKeys.all });
              toast.success(`Đã lưu và giao cho ${picked.length} lớp${studentIds.length ? ` (${studentIds.length} học sinh được chọn riêng)` : ''}.`);
              router.push(`/teacher/games/${id}?tab=results`);
            } catch (e) {
              toast.error(`Đã lưu trò chơi nhưng chưa giao được: ${e instanceof ApiError ? e.message : 'lỗi mạng'}. Thầy cô giao lại ở thẻ “Giao cho lớp”.`);
              router.push(`/teacher/games/${id}?tab=assign`);
            } finally {
              setAssigning(false);
            }
          }}
        />
      </div>
    </div>
  );
}

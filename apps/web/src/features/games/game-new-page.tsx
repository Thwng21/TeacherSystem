'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO, GAME_TEMPLATES, type GameTemplate } from '@teacheros/shared';
import { PageHeader } from '@/components/ui/page';
import { ApiError } from '@/lib/api-client';
import { useCreateGame } from './api';
import { GameForm } from './game-form';
import { TemplateGallery } from './games-list-page';
import { emptyData } from './templates';

export function GameNewPage() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('template');
  const template = GAME_TEMPLATES.includes(raw as GameTemplate) ? (raw as GameTemplate) : null;
  const create = useCreateGame();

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
          saving={create.isPending}
          submitLabel="Lưu trò chơi"
          onSubmit={async (v) => {
            try {
              const g = await create.mutateAsync({ ...v, description: v.description || undefined, template });
              toast.success('Đã lưu. Giờ thầy có thể giao trò chơi cho lớp.');
              router.push(`/teacher/games/${g.id}?tab=assign`);
            } catch (e) {
              toast.error(e instanceof ApiError ? e.message : 'Không lưu được trò chơi');
            }
          }}
        />
      </div>
    </div>
  );
}

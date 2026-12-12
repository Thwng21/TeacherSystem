import type { ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './button';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-xs bg-ivory-200/70', className)} />;
}

/** Khung chờ cho bảng/danh sách — giữ bố cục ổn định khi tải. */
export function ListSkeleton({ rows = 5, label = 'Đang tải dữ liệu' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-ivory-200">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 py-3.5">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-start gap-2 border-l-2 border-ivory-300 py-4 pl-5', className)}>
      {icon && <div className="text-subtle [&>svg]:size-5">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {description && <div className="max-w-prose text-[13px] text-muted">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const message = error instanceof Error ? error.message : 'Đã có lỗi xảy ra';
  return (
    <div role="alert" className={cn('flex items-start gap-3 border-l-2 border-critical bg-critical-soft/60 py-3 pl-4 pr-3', className)}>
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-critical" />
      <div className="flex-1">
        <p className="font-medium text-critical">Không tải được dữ liệu</p>
        <p className="text-[13px] text-muted">{message}</p>
      </div>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden className="size-3.5" /> Thử lại
        </Button>
      )}
    </div>
  );
}

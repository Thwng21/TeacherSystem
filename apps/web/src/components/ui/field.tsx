import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const control =
  'rounded-xs border border-ivory-300 bg-white px-3 text-sm text-ink placeholder:text-subtle ' +
  'transition-colors hover:border-navy-300 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-100 ' +
  'disabled:cursor-not-allowed disabled:bg-ivory-100 aria-[invalid=true]:border-critical';

/** Nơi dùng tự đặt bề rộng, chiều cao (w-…, h-…) thì không thêm cỡ mặc định, vì hai lớp cùng loại sẽ tranh nhau. */
const size = (className?: string) => cn(!/(^|\s)w-/.test(className ?? '') && 'w-full', !/(^|\s)h-/.test(className ?? '') && 'h-10');

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode;
}

/** Nhãn + điều khiển + gợi ý + lỗi, nối đúng aria-describedby. */
export function Field({ label, error, hint, required, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-critical" aria-hidden>*</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined })}
      {hint && !error && (
        <p id={hintId} className="text-[12px] leading-4 text-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-[12px] leading-4 text-critical">
          {error}
        </p>
      )}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(control, size(className), className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn(control, size(className), 'pr-8', className)} {...props}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(control, 'w-full min-h-24 py-2', className)} {...props} />;
});

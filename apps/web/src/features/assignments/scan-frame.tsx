import { cn } from '@/lib/cn';

/** Tỉ lệ tờ phiếu A4 dọc */
export const A4_RATIO = 210 / 297;

export interface FrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Khung lớn nhất đúng tỉ lệ khổ giấy, nằm giữa hình, chừa mép để thấy viền giấy. */
export function frameRect(vw: number, vh: number, ratio: number): FrameRect {
  const w = Math.min(vw * 0.9, vh * 0.9 * ratio);
  const h = w / ratio;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
}

export function cameraError(e: unknown): string {
  const n = (e as DOMException)?.name;
  if (n === 'NotAllowedError') return 'Camera đang bị chặn. Bấm biểu tượng ổ khóa cạnh địa chỉ trang để cho phép.';
  if (n === 'NotFoundError') return 'Thiết bị này không có camera. Hãy dùng nút tải ảnh.';
  return 'Không mở được camera. Đóng ứng dụng khác đang dùng camera rồi thử lại.';
}

/** Khung canh đúng tỉ lệ khổ giấy; bên ngoài tối đi, cạnh nào khớp mép giấy thì chuyển xanh. */
export function FrameOverlay({ rect, vw, vh, sides }: { rect: FrameRect; vw: number; vh: number; sides: readonly boolean[] }) {
  const pos = { left: `${(rect.x / vw) * 100}%`, top: `${(rect.y / vh) * 100}%`, width: `${(rect.w / vw) * 100}%`, height: `${(rect.h / vh) * 100}%` };
  const all = sides.every(Boolean);
  const tone = (on: boolean) => (on ? 'border-[#4ade80]' : 'border-sun-500');
  const [t, r, b, l] = sides;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.5)]" style={pos}>
        <span className={cn('absolute inset-x-0 top-0 border-t-2', tone(t))} />
        <span className={cn('absolute inset-y-0 right-0 border-r-2', tone(r))} />
        <span className={cn('absolute inset-x-0 bottom-0 border-b-2', tone(b))} />
        <span className={cn('absolute inset-y-0 left-0 border-l-2', tone(l))} />
        {['-left-1 -top-1 border-l-[6px] border-t-[6px]', '-right-1 -top-1 border-r-[6px] border-t-[6px]', '-bottom-1 -left-1 border-b-[6px] border-l-[6px]', '-bottom-1 -right-1 border-b-[6px] border-r-[6px]'].map((c) => (
          <span key={c} className={cn('absolute size-9', c, tone(all))} />
        ))}
      </div>
    </div>
  );
}

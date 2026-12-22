import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** Mã QR dạng SVG, vẽ ngay trên máy (không gửi nội dung ra dịch vụ nào). */
export function QrCode({ value, className, label = 'Mã QR' }: { value: string; className?: string; label?: string }) {
  const { n, d } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { n, d };
  }, [value]);
  return (
    <svg role="img" aria-label={label} viewBox={`-4 -4 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" className={className}>
      <rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

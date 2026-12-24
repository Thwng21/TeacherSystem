'use client';

import { usePathname } from 'next/navigation';

/** Trang lớp và học sinh dùng chung cho giáo viên và giáo vụ; liên kết phải ở lại đúng khu đang mở. */
export function useArea(): { base: '/teacher' | '/office'; office: boolean } {
  const office = /^\/office(\/|$)/.test(usePathname());
  return { base: office ? '/office' : '/teacher', office };
}

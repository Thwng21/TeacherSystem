/** Đường dẫn tới trang làm giấy mời, mở sẵn đúng lớp hoặc đúng các em */
export function inviteHref(base: '/teacher' | '/office', o: { ids?: string[]; classId?: string; doc?: 'meeting' | 'private' }): string {
  const q = new URLSearchParams({ doc: o.doc ?? 'meeting' });
  if (o.ids?.length) q.set('ids', o.ids.join(','));
  else if (o.classId) q.set('classId', o.classId);
  return `${base === '/office' ? '/office/papers' : '/teacher/students/invite'}?${q}`;
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SeatingLayout } from '@teacheros/shared';
import { api } from '@/lib/api-client';

export interface SeatingStudent {
  id: string;
  number: number | null;
  code: string;
  fullName: string;
  gender: string | null;
}
export interface SeatingPlanItem {
  id: string;
  name: string;
  layout: SeatingLayout;
  updatedAt: string;
}
export interface SeatingData {
  class: { id: string; name: string; room: string | null };
  students: SeatingStudent[];
  plans: SeatingPlanItem[];
}

const key = (classId: string | undefined) => ['seating', classId];

export const useSeating = (classId: string | undefined) =>
  useQuery({ queryKey: key(classId), queryFn: () => api<SeatingData>(`/seating/classes/${classId}`), enabled: !!classId, refetchOnWindowFocus: false });

export function useSeatingMutations(classId: string) {
  const qc = useQueryClient();
  const put = (fn: (plans: SeatingPlanItem[]) => SeatingPlanItem[]) => qc.setQueryData<SeatingData>(key(classId), (d) => (d ? { ...d, plans: fn(d.plans) } : d));
  return {
    create: useMutation({
      mutationFn: (body: { name: string; layout: SeatingLayout }) => api<SeatingPlanItem>(`/seating/classes/${classId}`, { method: 'POST', body }),
      onSuccess: (p) => put((l) => [...l, p]),
    }),
    save: useMutation({
      mutationFn: ({ id, ...body }: { id: string; name?: string; layout?: SeatingLayout }) => api<SeatingPlanItem>(`/seating/classes/${classId}/${id}`, { method: 'PUT', body }),
      onSuccess: (p) => put((l) => l.map((x) => (x.id === p.id ? p : x))),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<void>(`/seating/classes/${classId}/${id}`, { method: 'DELETE' }),
      onSuccess: (_r, id) => put((l) => l.filter((x) => x.id !== id)),
    }),
  };
}

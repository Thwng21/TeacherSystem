import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClassGroup } from '@teacheros/shared';
import { api } from '@/lib/api-client';

export interface GroupMember {
  id: string;
  number: number | null;
  fullName: string;
  gender: string | null;
  average: number | null;
  absent: boolean;
}
export interface GroupsData {
  students: GroupMember[];
  groups: ClassGroup[];
}
export interface HelpData {
  open: boolean;
  hands: { studentId: string; fullName: string; note: string; waited: number }[];
}
export interface MyHelp {
  lesson: { id: string; subject: string } | null;
  hand: { position: number; note: string; waited: number } | null;
}

// Khóa nằm trong 'attendance' để lưu điểm danh xong thì danh sách em vắng tự cập nhật
const groupsKey = (classId: string, entryId: string) => ['attendance', 'groups', classId, entryId] as const;

export const useGroups = (classId: string, entryId: string) =>
  useQuery({ queryKey: groupsKey(classId, entryId), queryFn: () => api<GroupsData>(`/classroom/groups/${classId}`, { query: { entry: entryId } }), refetchOnWindowFocus: false });

export function useSaveGroups(classId: string, entryId: string) {
  const qc = useQueryClient();
  const key = groupsKey(classId, entryId);
  return useMutation({
    mutationFn: (groups: ClassGroup[]) => api<{ groups: ClassGroup[] }>(`/classroom/groups/${classId}`, { method: 'PUT', body: { groups } }),
    scope: { id: `groups-${classId}` },
    onMutate: async (groups) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<GroupsData>(key);
      if (before) qc.setQueryData<GroupsData>(key, { ...before, groups });
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
    },
  });
}

const helpKey = (entryId: string) => ['help', entryId] as const;

/** live = tiết đang diễn ra: hỏi máy chủ vài giây một lần. */
export const useHelp = (entryId: string, live: boolean) =>
  useQuery({ queryKey: helpKey(entryId), queryFn: () => api<HelpData>(`/classroom/help/${entryId}`), enabled: live, refetchInterval: live ? 5_000 : false, staleTime: 0, retry: 1 });

export function useHelpActions(entryId: string) {
  const qc = useQueryClient();
  const onSuccess = (d: HelpData) => qc.setQueryData(helpKey(entryId), d);
  return {
    done: useMutation({ mutationFn: (studentId: string) => api<HelpData>(`/classroom/help/${entryId}/${studentId}`, { method: 'DELETE' }), onSuccess }),
    setOpen: useMutation({ mutationFn: (open: boolean) => api<HelpData>(`/classroom/help/${entryId}`, { method: 'PUT', body: { open } }), onSuccess }),
  };
}

const mineKey = ['student-help'] as const;

/** Đang chờ thì hỏi thường xuyên để biết tới lượt; ngoài giờ học thì thưa hơn. */
export const useMyHelp = () =>
  useQuery({
    queryKey: mineKey,
    queryFn: () => api<MyHelp>('/student/help'),
    refetchInterval: (q) => (q.state.data?.hand ? 6_000 : q.state.data?.lesson ? 60_000 : 120_000),
    retry: false,
  });

export function useMyHelpActions() {
  const qc = useQueryClient();
  const onSuccess = (d: MyHelp) => qc.setQueryData(mineKey, d);
  return {
    raise: useMutation({ mutationFn: (note: string) => api<MyHelp>('/student/help', { method: 'POST', body: { note } }), onSuccess }),
    lower: useMutation({ mutationFn: () => api<MyHelp>('/student/help', { method: 'DELETE' }), onSuccess }),
  };
}

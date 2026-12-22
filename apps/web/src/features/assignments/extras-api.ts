import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface AssignmentOptions {
  monitorFocus: boolean;
  requireFull: boolean;
  blockCopy: boolean;
  allowComments: boolean;
}

export type FocusKind = 'HIDDEN' | 'BLUR' | 'FULLSCREEN' | 'PASTE';

export interface MonitorRow {
  studentId: string;
  fullName: string;
  studentNumber: number | null;
  state: 'NONE' | 'DOING' | 'DONE';
  attemptNo: number;
  startedAt: string | null;
  savedAt: string | null;
  submittedAt: string | null;
  deadline: string | null;
  answered: number;
  leaves: number;
  awaySeconds: number;
  pastes: number;
  events: { id: string; kind: FocusKind; leftAt: string; seconds: number }[];
}

export interface MonitorData {
  assignment: { id: string; title: string; questions: number; timeLimitMinutes: number | null };
  class: { id: string; name: string };
  options: AssignmentOptions;
  rows: MonitorRow[];
  serverTime: string;
}

export interface QuestionThread {
  assignmentId: string;
  title: string;
  studentId: string;
  student: string;
  className: string;
  count: number;
  last: { body: string; fromTeacher: boolean; createdAt: string };
  waiting: boolean;
  unread: number;
  isPublic: boolean;
}

export interface ThreadDetail {
  assignment: { id: string; title: string; online: boolean };
  student: { id: string; fullName: string };
  messages: { id: string; fromTeacher: boolean; body: string; isPublic: boolean; createdAt: string; readAt: string | null }[];
}

export interface StudentMessage {
  id: string;
  fromTeacher: boolean;
  author: string;
  body: string;
  createdAt: string;
  isPublic: boolean;
  canDelete: boolean;
}

const OPT = (id: string) => ['assignment-options', id] as const;
const QA = ['assignment-questions'] as const;
const threadKey = (a: string, s: string) => [...QA, a, s] as const;
const MINE = (id: string) => ['student-questions', id] as const;

// ───────── Tùy chọn và giám sát ─────────

export const useAssignmentOptions = (id: string) => useQuery({ queryKey: OPT(id), queryFn: () => api<AssignmentOptions>(`/assignments/${id}/options`) });

export function useSaveOptions(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<AssignmentOptions>) => api<AssignmentOptions>(`/assignments/${id}/options`, { method: 'PUT', body }),
    onSuccess: (r) => {
      qc.setQueryData(OPT(id), r);
      void qc.invalidateQueries({ queryKey: ['assignment-monitor', id] });
    },
  });
}

export const useMonitor = (id: string, classId: string | null, live: boolean) =>
  useQuery({
    queryKey: ['assignment-monitor', id, classId],
    queryFn: () => api<MonitorData>(`/assignments/${id}/classes/${classId}/monitor`),
    enabled: !!classId,
    refetchInterval: live ? 5000 : false,
    staleTime: 0,
  });

// ───────── Hỏi đáp: giáo viên ─────────

export const useQuestionInbox = () => useQuery({ queryKey: [...QA, 'inbox'], queryFn: () => api<{ threads: QuestionThread[]; waiting: number }>('/assignment-questions'), refetchInterval: 60_000 });

export const useThread = (assignmentId: string | undefined, studentId: string | undefined) =>
  useQuery({
    queryKey: threadKey(assignmentId ?? '', studentId ?? ''),
    queryFn: () => api<ThreadDetail>(`/assignment-questions/${assignmentId}/${studentId}`),
    enabled: !!assignmentId && !!studentId,
    refetchInterval: 30_000,
  });

function useThreadDone(a: string, s: string) {
  const qc = useQueryClient();
  return (t: ThreadDetail) => {
    qc.setQueryData(threadKey(a, s), t);
    void qc.invalidateQueries({ queryKey: [...QA, 'inbox'] });
  };
}

export function useReply(a: string, s: string) {
  return useMutation({ mutationFn: (body: { body: string; isPublic: boolean }) => api<ThreadDetail>(`/assignment-questions/${a}`, { method: 'POST', body: { studentId: s, ...body } }), onSuccess: useThreadDone(a, s) });
}

export function useSetPublic(a: string, s: string) {
  return useMutation({
    mutationFn: ({ id, isPublic }: { id: string; isPublic: boolean }) => api<ThreadDetail>(`/assignment-questions/messages/${id}`, { method: 'PATCH', body: { isPublic } }),
    onSuccess: useThreadDone(a, s),
  });
}

export function useRemoveMessage(a: string, s: string) {
  return useMutation({ mutationFn: (id: string) => api<ThreadDetail>(`/assignment-questions/messages/${id}`, { method: 'DELETE' }), onSuccess: useThreadDone(a, s) });
}

// ───────── Hỏi đáp: học sinh ─────────

export const useMyQuestions = (id: string) =>
  useQuery({ queryKey: MINE(id), queryFn: () => api<{ allow: boolean; mine: StudentMessage[]; shared: StudentMessage[][] }>(`/student/assignments/${id}/comments`), refetchInterval: 60_000 });

export function useAsk(id: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: string) => api(`/student/assignments/${id}/comments`, { method: 'POST', body: { body } }), onSuccess: () => qc.invalidateQueries({ queryKey: MINE(id) }) });
}

export function useWithdraw(id: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (cid: string) => api(`/student/assignments/comments/${cid}`, { method: 'DELETE' }), onSettled: () => qc.invalidateQueries({ queryKey: MINE(id) }) });
}

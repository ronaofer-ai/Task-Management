import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Board, CreateTaskInput, Task, TaskHistory, TaskOptions, UpdateTaskInput } from '@taskflow/contracts';
import { api } from './api';
import { LIST_KEY, projectKey } from './projects';
import { useToast } from './toast';
import { useErrorText } from './useErrorText';

const boardKey = (projectId: string) => ['board', projectId] as const;
const taskKey = (id: string) => ['tasks', id] as const;
const historyKey = (id: string) => ['tasks', id, 'history'] as const;

export const useBoard = (projectId: string) =>
  useQuery({ queryKey: boardKey(projectId), queryFn: () => api<Board>(`/projects/${projectId}/board`), retry: false });
export const useTask = (id: string) => useQuery({ queryKey: taskKey(id), queryFn: () => api<Task>(`/tasks/${id}`), retry: false });
export const useNewTaskOptions = (projectId: string) =>
  useQuery({ queryKey: ['task-options', projectId], queryFn: () => api<TaskOptions>(`/projects/${projectId}/task-options`), retry: false });
export const useTaskOptions = (id: string, enabled: boolean) =>
  useQuery({ queryKey: ['tasks', id, 'options'], queryFn: () => api<TaskOptions>(`/tasks/${id}/options`), retry: false, enabled });
export const useTaskHistory = (id: string) =>
  useInfiniteQuery({
    queryKey: historyKey(id),
    queryFn: ({ pageParam }) => api<TaskHistory>(`/tasks/${id}/history${pageParam ? `?cursor=${pageParam}` : ''}`),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });

/** The board, and the counters in the project header and list. */
function refreshAround(qc: QueryClient, task: Task) {
  void qc.invalidateQueries({ queryKey: boardKey(task.project.id) });
  void qc.invalidateQueries({ queryKey: projectKey(task.project.id) });
  void qc.invalidateQueries({ queryKey: LIST_KEY });
}

export function useCreateTask(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTaskInput) => api<Task>(`/projects/${projectId}/tasks`, { method: 'POST', body }),
    onSuccess: (task) => {
      qc.setQueryData(taskKey(task.id), task);
      refreshAround(qc, task);
    },
  });
}

type Change = Omit<UpdateTaskInput, 'updatedAt'>;
interface TaskEdit {
  /** Computed from the latest version, so quick clicks in a people list add up. */
  change: Change | ((latest: Task) => Change);
  message: string;
}

/**
 * Edits of one task are sent one after the other, each based on the version the screen shows, and one made
 * on an outdated version is refused. The message shows even if the drawer was closed meanwhile.
 */
export function useUpdateTask(id: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const errorText = useErrorText();
  return useMutation({
    scope: { id: `task-${id}` },
    mutationFn: ({ change }: TaskEdit) => {
      const latest = qc.getQueryData<Task>(taskKey(id))!;
      const body = { ...(typeof change === 'function' ? change(latest) : change), updatedAt: latest.updatedAt };
      return api<Task>(`/tasks/${id}`, { method: 'PATCH', body });
    },
    onMutate: ({ change }) => {
      if (typeof change === 'function') return;
      // Text and the start date show at once; an error loads the saved version again.
      const { title, description, startDate } = change;
      const shown = Object.fromEntries(Object.entries({ title, description, startDate }).filter(([, value]) => value !== undefined));
      qc.setQueryData<Task>(taskKey(id), (task) => task && { ...task, ...shown });
    },
    onSuccess: (task, { message }) => {
      qc.setQueryData(taskKey(id), task);
      void qc.invalidateQueries({ queryKey: historyKey(id) });
      refreshAround(qc, task);
      toast(message);
    },
    onError: (error) => {
      toast(errorText(error), 'error');
      return qc.invalidateQueries({ queryKey: taskKey(id) });
    },
  });
}

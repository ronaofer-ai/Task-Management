import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateMilestoneInput, CreateProjectInput, Project, ProjectCandidates, ProjectList, UpdateProjectInput } from '@taskflow/contracts';
import type { ProjectRole } from '@taskflow/domain';
import { api } from './api';

const PROJECTS_KEY = ['projects'] as const;
export const LIST_KEY = [...PROJECTS_KEY, 'list'] as const;
export const projectKey = (id: string) => [...PROJECTS_KEY, 'one', id] as const;
const candidatesKey = (id: string) => [...PROJECTS_KEY, 'candidates', id] as const;

export const useProjects = () => useQuery({ queryKey: LIST_KEY, queryFn: () => api<ProjectList>('/projects'), retry: false });
export const useProject = (id: string) =>
  useQuery({ queryKey: projectKey(id), queryFn: () => api<Project>(`/projects/${id}`), retry: false });
export const useProjectCandidates = (id: string) =>
  useQuery({ queryKey: candidatesKey(id), queryFn: () => api<ProjectCandidates>(`/projects/${id}/candidates`), retry: false });

/** Every change answers with the whole project; the list and the people who can be added follow. */
function useProjectMutation<V>(mutationFn: (input: V) => Promise<Project>, id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (project) => {
      qc.setQueryData(projectKey(project.id), project);
      void qc.invalidateQueries({ queryKey: LIST_KEY });
      void qc.invalidateQueries({ queryKey: candidatesKey(project.id) });
    },
    // The screen was out of date (another manager changed the project): load what is there now.
    onError: () => (id ? qc.invalidateQueries({ queryKey: projectKey(id) }) : undefined),
  });
}

export const useCreateProject = () =>
  useProjectMutation((body: CreateProjectInput) => api<Project>('/projects', { method: 'POST', body }));
export const useUpdateProject = (id: string) =>
  useProjectMutation((body: UpdateProjectInput) => api<Project>(`/projects/${id}`, { method: 'PATCH', body }), id);
export const useSetArchived = (id: string) =>
  useProjectMutation((archived: boolean) => api<Project>(`/projects/${id}/${archived ? 'archive' : 'restore'}`, { method: 'POST' }), id);
export const useSetProjectMember = (id: string) =>
  useProjectMutation(
    ({ userId, role }: { userId: string; role: ProjectRole }) => api<Project>(`/projects/${id}/members/${userId}`, { method: 'PUT', body: { role } }),
    id,
  );
export const useRemoveProjectMember = (id: string) =>
  useProjectMutation((userId: string) => api<Project>(`/projects/${id}/members/${userId}`, { method: 'DELETE' }), id);
export const useAddProjectTeam = (id: string) =>
  useProjectMutation((teamId: string) => api<Project>(`/projects/${id}/teams`, { method: 'POST', body: { teamId } }), id);
export const useAddMilestone = (id: string) =>
  useProjectMutation((body: CreateMilestoneInput) => api<Project>(`/projects/${id}/milestones`, { method: 'POST', body }), id);
export const useDeleteMilestone = (id: string) =>
  useProjectMutation((milestoneId: string) => api<Project>(`/projects/${id}/milestones/${milestoneId}`, { method: 'DELETE' }), id);

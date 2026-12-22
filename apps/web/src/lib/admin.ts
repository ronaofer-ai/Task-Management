import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminUser, AssignableRole, InviteUserInput, OrgSettings, Team } from '@taskflow/contracts';
import { api } from './api';
import { ME_KEY } from './session';

const USERS_KEY = ['users'] as const;
const TEAMS_KEY = ['teams'] as const;
const ORG_KEY = ['org-settings'] as const;

export const useUsers = () => useQuery({ queryKey: USERS_KEY, queryFn: () => api<AdminUser[]>('/users'), retry: false });
export const useTeams = () => useQuery({ queryKey: TEAMS_KEY, queryFn: () => api<Team[]>('/teams'), retry: false });

/** Users show their teams and teams show their members, so every change refreshes both lists. */
function useAdminMutation<V, R>(mutationFn: (input: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: USERS_KEY }), qc.invalidateQueries({ queryKey: TEAMS_KEY })]),
  });
}

export const useInviteUser = () =>
  useAdminMutation((body: InviteUserInput) => api<AdminUser>('/users/invitations', { method: 'POST', body }));
export const useResendInvitation = () =>
  useAdminMutation((id: string) => api<AdminUser>(`/users/${id}/invitation`, { method: 'POST' }));
export const useChangeRole = () =>
  useAdminMutation(({ id, systemRole }: { id: string; systemRole: AssignableRole }) =>
    api<AdminUser>(`/users/${id}`, { method: 'PATCH', body: { systemRole } }),
  );
export const useSetUserEnabled = () =>
  useAdminMutation(({ id, enabled }: { id: string; enabled: boolean }) =>
    api<AdminUser>(`/users/${id}/${enabled ? 'enable' : 'disable'}`, { method: 'POST' }),
  );

export const useCreateTeam = () => useAdminMutation((name: string) => api<Team>('/teams', { method: 'POST', body: { name } }));
export const useRenameTeam = () =>
  useAdminMutation(({ id, name }: { id: string; name: string }) => api<Team>(`/teams/${id}`, { method: 'PATCH', body: { name } }));
export const useSetTeamMember = () =>
  useAdminMutation(({ teamId, userId, member }: { teamId: string; userId: string; member: boolean }) =>
    api<Team>(`/teams/${teamId}/members/${userId}`, { method: member ? 'PUT' : 'DELETE' }),
  );
export const useSetTeamLead = () =>
  useAdminMutation(({ teamId, userId }: { teamId: string; userId: string | null }) =>
    api<Team>(`/teams/${teamId}/lead`, { method: 'PUT', body: { userId } }),
  );

export const useOrgSettings = () =>
  useQuery({ queryKey: ORG_KEY, queryFn: () => api<OrgSettings>('/org/settings'), retry: false, refetchOnReconnect: false });

export function useSaveOrgSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: OrgSettings) => api<OrgSettings>('/org/settings', { method: 'PUT', body }),
    onSuccess: (saved) => {
      qc.setQueryData(ORG_KEY, saved);
      void qc.invalidateQueries({ queryKey: ME_KEY });
    },
    onError: () => qc.invalidateQueries({ queryKey: ORG_KEY }),
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me, SignInInput, UpdateMeInput } from '@taskflow/contracts';
import { api, ApiError } from './api';

export const ME_KEY = ['me'] as const;

/** The signed-in user, or null when there is no session. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api<Me>('/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    // A user who was disabled leaves the interface without waiting for their next action (ORG-4).
    refetchInterval: (query) => (query.state.data ? 30_000 : false),
    refetchOnWindowFocus: 'always',
    retry: false,
  });
}

export function useSignIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SignInInput) => api<Me>('/session', { method: 'POST', body: input }),
    onSuccess: (me) => qc.setQueryData(ME_KEY, me),
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/session', { method: 'DELETE' }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(ME_KEY, null);
    },
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMeInput) => api<Me>('/me', { method: 'PATCH', body: input }),
    onSuccess: (me) => qc.setQueryData(ME_KEY, me),
  });
}

import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import type { Session } from '@/modules/identity/types'

// Sign-in sessions: your own (any user) and everyone's (users.manage).
// A signed-out session stops working immediately (its requests get 401).

const REFETCH_MS = 30_000

export const mySessionsQuery = queryOptions({
  queryKey: ['sessions', 'mine'],
  queryFn: ({ signal }) => api<Session[]>('/api/auth/sessions', { signal }),
  refetchInterval: REFETCH_MS,
})

/** Active sessions of every user (or one user), most recent activity first. */
export const allSessionsQuery = (userId?: string) =>
  queryOptions({
    queryKey: ['sessions', 'all', userId ?? ''],
    queryFn: ({ signal }) => api<Session[]>(`/api/sessions${qs({ user: userId })}`, { signal }),
    refetchInterval: REFETCH_MS,
  })

function useInvalidateSessions() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['sessions'] })
}

/** Signs one of your own sessions out. */
export function useRevokeMySession() {
  const invalidate = useInvalidateSessions()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** Signs out every session of yours except this browser. */
export function useRevokeOtherSessions() {
  const invalidate = useInvalidateSessions()
  return useMutation({
    mutationFn: () => api<{ signed_out: number }>('/api/auth/sessions/revoke-others', { method: 'POST' }),
    onSuccess: invalidate,
  })
}

/** Admin: signs any user's session out. */
export function useAdminRevokeSession() {
  const invalidate = useInvalidateSessions()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** Admin: signs a user out everywhere (for yourself, this browser stays signed in). */
export function useRevokeUserSessions() {
  const invalidate = useInvalidateSessions()
  return useMutation({
    mutationFn: (userId: string) => api<{ signed_out: number }>(`/api/users/${userId}/sessions`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

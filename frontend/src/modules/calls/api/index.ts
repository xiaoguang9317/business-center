import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import type {
  CallsConfig,
  CallsStats,
  Connection,
  Interview,
  InterviewInput,
  Invite,
  InviteInfo,
  MailMessage,
  MailPage,
  Provider,
  Schedule,
  ScheduleEvent,
  SyncError,
} from '@/modules/calls/types'

export const configQuery = queryOptions({
  queryKey: ['calls', 'config'],
  queryFn: ({ signal }) => api<CallsConfig>('/api/calls/config', { signal }),
  staleTime: Infinity,
})

export const connectionsQuery = queryOptions({
  queryKey: ['calls', 'connections'],
  queryFn: ({ signal }) => api<Connection[]>('/api/calls/connections', { signal }),
})

export const invitesQuery = queryOptions({
  queryKey: ['calls', 'invites'],
  queryFn: ({ signal }) => api<Invite[]>('/api/calls/invites', { signal }),
})

export const scheduleQuery = (from: Date, to: Date, people: string[]) =>
  queryOptions({
    queryKey: ['calls', 'schedule', from.toISOString(), to.toISOString(), people],
    queryFn: ({ signal }) =>
      api<Schedule>(`/api/calls/schedule${qs({ from: from.toISOString(), to: to.toISOString(), connections: people.join(',') })}`, { signal }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })

export type InterviewFilters = { from?: string; to?: string; status?: string; q?: string; connection?: string }

export const interviewsQuery = (f: InterviewFilters) =>
  queryOptions({
    queryKey: ['calls', 'interviews', f],
    queryFn: ({ signal }) => api<Interview[]>(`/api/calls/interviews${qs(f)}`, { signal }),
    placeholderData: keepPreviousData,
  })

export const statsQuery = queryOptions({
  queryKey: ['calls', 'stats'],
  queryFn: ({ signal }) => api<CallsStats>(`/api/calls/stats${qs({ tz_offset: new Date().getTimezoneOffset() })}`, { signal }),
  refetchInterval: 60_000,
})

export const conflictsQuery = (connectionId: string, start: string, end: string, exclude?: string) =>
  queryOptions({
    queryKey: ['calls', 'conflicts', connectionId, start, end, exclude],
    queryFn: ({ signal }) =>
      api<{ conflicts: ScheduleEvent[]; errors: SyncError[] }>(
        `/api/calls/conflicts${qs({ connection_id: connectionId, start, end, exclude })}`,
        { signal },
      ),
    staleTime: 30_000,
  })

export const inviteInfoQuery = (token: string) =>
  queryOptions({
    queryKey: ['calls', 'invite-info', token],
    queryFn: ({ signal }) => api<InviteInfo>(`/api/calls/connect/${encodeURIComponent(token)}`, { signal }),
    retry: false,
  })

/** Everything in the module can change together — refresh it all. */
function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['calls'] })
}

export function useSaveInterview() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: InterviewInput & { id?: string }) =>
      id
        ? api<Interview>(`/api/calls/interviews/${id}`, { method: 'PATCH', body })
        : api<Interview>('/api/calls/interviews', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteInterview() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/calls/interviews/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export function useCreateInvite() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: { person_name: string; email: string; want_mail: boolean }) => api<Invite>('/api/calls/invites', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteInvite() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/calls/invites/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export function useUpdateConnection() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; person_name: string; color: number }) =>
      api<Connection>(`/api/calls/connections/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteConnection() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/calls/connections/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** Starts the provider's flow for the signed-in user's own calendar. */
export const connectSelf = (personName: string, provider: Provider, wantMail: boolean) =>
  api<{ url: string }>('/api/calls/connections/self', { method: 'POST', body: { person_name: personName, provider, want_mail: wantMail } })

export const mailListQuery = (connectionId: string, q: string, page = '') =>
  queryOptions({
    queryKey: ['calls', 'mail', connectionId, q, page],
    queryFn: ({ signal }) => api<MailPage>(`/api/calls/connections/${connectionId}/mail${qs({ q, page })}`, { signal }),
    staleTime: 60_000,
    retry: false,
  })

export const mailMessageQuery = (connectionId: string, id: string) =>
  queryOptions({
    queryKey: ['calls', 'mail-message', connectionId, id],
    queryFn: ({ signal }) => api<MailMessage>(`/api/calls/connections/${connectionId}/mail/${encodeURIComponent(id)}`, { signal }),
    staleTime: 5 * 60_000,
    retry: false,
  })

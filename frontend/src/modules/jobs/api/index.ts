import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import type {
  Application,
  ApplicationInput,
  ApplicationPage,
  Mailbox,
  Profile,
  ProfileInput,
  Stage,
  Stats,
  SyncResult,
} from '@/modules/jobs/types'

export const statsQuery = (days: number) =>
  queryOptions({
    queryKey: ['jobs', 'stats', days],
    queryFn: ({ signal }) => api<Stats>(`/api/jobs/stats${qs({ days, tz_offset: new Date().getTimezoneOffset() })}`, { signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  })

export const profilesQuery = queryOptions({
  queryKey: ['jobs', 'profiles'],
  queryFn: ({ signal }) => api<Profile[]>('/api/jobs/profiles', { signal }),
})

/** Connected mailboxes from the Call Manager (jobs.manage). */
export const mailboxesQuery = queryOptions({
  queryKey: ['jobs', 'mailboxes'],
  queryFn: ({ signal }) => api<Mailbox[]>('/api/jobs/mailboxes', { signal }),
})

export type ApplicationFilters = { profile?: string; stage?: Stage | ''; q?: string; limit?: number; offset?: number }

export const applicationsQuery = (f: ApplicationFilters) =>
  queryOptions({
    queryKey: ['jobs', 'applications', f],
    queryFn: ({ signal }) => api<ApplicationPage>(`/api/jobs/applications${qs(f)}`, { signal }),
    placeholderData: keepPreviousData,
  })

/** Everything in the module can change together — refresh it all. */
function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['jobs'] })
}

export function useSaveProfile() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: ProfileInput & { id?: string }) =>
      id ? api<Profile>(`/api/jobs/profiles/${id}`, { method: 'PATCH', body }) : api<Profile>('/api/jobs/profiles', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteProfile() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/jobs/profiles/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export function useSaveApplication() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: ApplicationInput & { id?: string }) =>
      id
        ? api<Application>(`/api/jobs/applications/${id}`, { method: 'PATCH', body })
        : api<Application>('/api/jobs/applications', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteApplication() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/jobs/applications/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** Scans profile mailboxes for application emails (can take up to ~45 s). */
export function useSync() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: { profile_id?: string; stale_only?: boolean }) => api<SyncResult>('/api/jobs/sync', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

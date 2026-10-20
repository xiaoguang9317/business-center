import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import type {
  AppEvent,
  Application,
  ApplicationInput,
  HourlyStats,
  ApplicationPage,
  Mailbox,
  NewExtensionKey,
  Profile,
  ProfileInput,
  Region,
  ResponseTimes,
  Stage,
  Stats,
} from '@/modules/jobs/types'

/** Dashboard scope: a region and/or a single profile ("" = all). */
export type StatsFilter = { region?: Region | ''; profile?: string }

export const statsQuery = (days: number, f: StatsFilter = {}) =>
  queryOptions({
    queryKey: ['jobs', 'stats', days, f.region ?? '', f.profile ?? ''],
    queryFn: ({ signal }) =>
      api<Stats>(`/api/jobs/stats${qs({ days, tz_offset: new Date().getTimezoneOffset(), region: f.region, profile: f.profile })}`, { signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  })

/** The viewer's IANA time zone ("Europe/Berlin"); "UTC" when the browser doesn't say. */
export const viewerTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export type HourlyParams = { from: string; to: string; region?: Region | '' }

/**
 * Applied / interviewed / rejected per hour of the day (sum and daily average)
 * over an inclusive date range. A region picks its own zone on the server
 * (US Eastern, EET, Brasília, Beijing); without one the viewer's zone is used.
 */
export const hourlyQuery = (p: HourlyParams) =>
  queryOptions({
    queryKey: ['jobs', 'hourly', p.from, p.to, p.region ?? ''],
    queryFn: ({ signal }) =>
      api<HourlyStats>(
        `/api/jobs/stats/hourly${qs({ from: p.from, to: p.to, region: p.region, tz: p.region ? undefined : viewerTimeZone() })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  })

/** Time to the first answer per region, ?from=&to= read in each region's own zone. */
export const responseTimesQuery = (p: { from: string; to: string }) =>
  queryOptions({
    queryKey: ['jobs', 'response-times', p.from, p.to],
    queryFn: ({ signal }) => api<ResponseTimes>(`/api/jobs/stats/response-times${qs({ from: p.from, to: p.to })}`, { signal }),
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

export type ApplicationFilters = { profile?: string; stage?: Stage | ''; rstep?: string; source?: string; q?: string; limit?: number; offset?: number }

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

/** An application's stage changes, oldest first. */
export const historyQuery = (id: string) =>
  queryOptions({
    queryKey: ['jobs', 'history', id],
    queryFn: ({ signal }) => api<AppEvent[]>(`/api/jobs/applications/${id}/history`, { signal }),
  })

/** What a stage change can carry: where a rejection happened, or the interview details. */
export type StageExtra = Pick<ApplicationInput, 'rejected_step' | 'ats_score' | 'industry'>

/** Changes the stage (the main workflow), optimistically in every loaded list. */
export function useSetStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, stage, ...extra }: { id: string; stage: Stage } & StageExtra) =>
      api<Application>(`/api/jobs/applications/${id}`, { method: 'PATCH', body: { stage, ...extra } }),
    onMutate: async ({ id, stage, ...extra }) => {
      const key = ['jobs', 'applications']
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueriesData<ApplicationPage>({ queryKey: key })
      qc.setQueriesData<ApplicationPage>({ queryKey: key }, (old) =>
        old ? { ...old, items: old.items.map((a) => (a.id === id ? ({ ...a, stage, ...extra } as Application) : a)) } : old,
      )
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev.forEach(([k, data]) => qc.setQueryData(k, data)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  })
}

/** A new extension key for the profile (replaces the old one); the key is returned only this once. */
export function useCreateExtensionKey() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (profileId: string) => api<NewExtensionKey>(`/api/jobs/profiles/${profileId}/extension-key`, { method: 'POST' }),
    onSuccess: invalidate,
  })
}

export function useDeleteExtensionKey() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (profileId: string) => api<void>(`/api/jobs/profiles/${profileId}/extension-key`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

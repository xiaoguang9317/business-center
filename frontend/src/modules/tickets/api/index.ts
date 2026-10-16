import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import type { Period, PeriodList, Summary, Ticket, TicketInput } from '@/modules/tickets/types'

/** One period's tickets (`start` = any day in it). */
export const ticketsQuery = (period: Period, start: string) =>
  queryOptions({
    queryKey: ['tickets', 'list', period, start],
    queryFn: ({ signal }) => api<PeriodList>(`/api/tickets${qs({ period, start })}`, { signal }),
    placeholderData: keepPreviousData,
  })

/** Counts for the current day / week / month / year (from the viewer's local date). */
export const summaryQuery = (today: string) =>
  queryOptions({
    queryKey: ['tickets', 'summary', today],
    queryFn: ({ signal }) => api<Summary>(`/api/tickets/summary${qs({ today })}`, { signal }),
    placeholderData: keepPreviousData,
  })

export const tagsQuery = queryOptions({
  queryKey: ['tickets', 'tags'],
  queryFn: ({ signal }) => api<string[]>('/api/tickets/tags', { signal }),
  staleTime: 60_000,
})

function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['tickets'] })
}

export function useSaveTicket() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: TicketInput & { id?: string }) =>
      id ? api<Ticket>(`/api/tickets/${id}`, { method: 'PATCH', body }) : api<Ticket>('/api/tickets', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

/** Moves a ticket to another status right away (board clicks and drops). */
export function useSetStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (t: Ticket) =>
      api<Ticket>(`/api/tickets/${t.id}`, {
        method: 'PATCH',
        body: { period: t.period, period_start: t.period_start, title: t.title, notes: t.notes, status: t.status, priority: t.priority, tag: t.tag },
      }),
    onMutate: async (t) => {
      const key = ['tickets', 'list', t.period, t.period_start]
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<PeriodList>(key)
      qc.setQueryData<PeriodList>(key, (old) => (old ? { ...old, tickets: old.tickets.map((x) => (x.id === t.id ? { ...x, status: t.status } : x)) } : old))
      return { prev, key }
    },
    onError: (_e, _t, ctx) => ctx && qc.setQueryData(ctx.key, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['tickets'] }),
  })
}

export function useDeleteTicket() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/tickets/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export function useCarryOver() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: { period: Period; start: string }) => api<{ moved: number }>('/api/tickets/carry-over', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

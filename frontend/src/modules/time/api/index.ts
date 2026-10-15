import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import { getLocale } from '@/core/i18n/locale'
import type { Category, CategoryInput, Entry, EntryInput } from '@/modules/time/types'

/** The user's categories; the first call creates the starter ones (in the current language). */
export const categoriesQuery = queryOptions({
  queryKey: ['time', 'categories'],
  queryFn: ({ signal }) => api<Category[]>(`/api/time/categories${qs({ lang: getLocale() })}`, { signal }),
})

export const timerQuery = queryOptions({
  queryKey: ['time', 'timer'],
  queryFn: ({ signal }) => api<{ running: Entry | null }>('/api/time/timer', { signal }),
  refetchInterval: 60_000,
})

/** Entries overlapping [from, to) (local midnights). */
export const entriesQuery = (from: Date, to: Date) =>
  queryOptions({
    queryKey: ['time', 'entries', from.toISOString(), to.toISOString()],
    queryFn: ({ signal }) => api<Entry[]>(`/api/time/entries${qs({ from: from.toISOString(), to: to.toISOString() })}`, { signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })

/** Timer, entries and categories all move together — refresh the module. */
function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['time'] })
}

export function useSaveCategory() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: CategoryInput & { id?: string }) =>
      id ? api<Category>(`/api/time/categories/${id}`, { method: 'PATCH', body }) : api<Category>('/api/time/categories', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteCategory() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/time/categories/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** New display order, applied right away. */
export function useReorderCategories() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) => api<void>('/api/time/categories/order', { method: 'POST', body: { ids } }),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: categoriesQuery.queryKey })
      const prev = qc.getQueryData(categoriesQuery.queryKey)
      qc.setQueryData(categoriesQuery.queryKey, (old) =>
        old ? [...old].sort((a, b) => (ids.indexOf(a.id) + 1 || 1e9) - (ids.indexOf(b.id) + 1 || 1e9)).map((c) => ({ ...c, position: ids.indexOf(c.id) })) : old,
      )
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(categoriesQuery.queryKey, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: categoriesQuery.queryKey }),
  })
}

/** Starts a timer (stopping the running one first). */
export function useStartTimer() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: { category_id: string; note?: string }) => api<{ running: Entry }>('/api/time/timer/start', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useStopTimer() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: () => api<{ stopped: Entry | null }>('/api/time/timer/stop', { method: 'POST' }),
    onSuccess: invalidate,
  })
}

export function useSaveEntry() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...body }: EntryInput & { id?: string }) =>
      id ? api<Entry>(`/api/time/entries/${id}`, { method: 'PATCH', body }) : api<Entry>('/api/time/entries', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteEntry() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/time/entries/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

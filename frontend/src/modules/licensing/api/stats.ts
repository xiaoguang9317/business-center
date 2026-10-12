import { queryOptions } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { Stats } from '@/modules/licensing/types'

export const statsQuery = queryOptions({
  queryKey: ['licensing', 'stats'],
  queryFn: ({ signal }) => api<Stats>('/api/licensing/stats', { signal }),
  refetchInterval: 30_000,
})

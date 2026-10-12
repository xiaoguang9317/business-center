import { queryOptions } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { PublicKey } from '@/modules/licensing/types'

export const publicKeyQuery = queryOptions({
  queryKey: ['public-key'],
  queryFn: ({ signal }) => api<PublicKey>('/api/public-key', { signal }),
  staleTime: Infinity,
})

import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '@/core/api/client'
import type { License, LicenseFilters, NewLicense, Page } from '@/modules/licensing/types'

export const PAGE_SIZE = 15
/** Rows-per-page choices (the server allows up to 100). */
export const PAGE_SIZES = [15, 50, 100]

export const licensesQuery = (f: LicenseFilters) =>
  queryOptions({
    queryKey: ['licenses', 'list', f],
    queryFn: ({ signal }) =>
      api<Page<License>>(
        `/api/licenses${qs({ q: f.q, state: f.state, product: f.product, limit: f.size ?? PAGE_SIZE, offset: ((f.page ?? 1) - 1) * (f.size ?? PAGE_SIZE) })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  })

export const licenseQuery = (id: string) =>
  queryOptions({
    queryKey: ['licenses', 'detail', id],
    queryFn: ({ signal }) => api<License>(`/api/licenses/${encodeURIComponent(id)}`, { signal }),
  })

/** Refresh everything a license change can affect. */
function useInvalidateLicenses() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['licenses'] })
    qc.invalidateQueries({ queryKey: ['licensing', 'stats'] })
    qc.invalidateQueries({ queryKey: ['products'] })
  }
}

export function useCreateLicense() {
  const invalidate = useInvalidateLicenses()
  return useMutation({
    mutationFn: (body: NewLicense) => api<License>('/api/licenses', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useSetLicenseStatus() {
  const invalidate = useInvalidateLicenses()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'revoke' | 'restore' }) =>
      api<License>(`/api/licenses/${id}/${action}`, { method: 'POST' }),
    onSuccess: invalidate,
  })
}

export const randomPayload = () => api<{ payload: string }>('/api/payload/random').then((r) => r.payload)

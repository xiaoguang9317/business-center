import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { Product } from '@/modules/licensing/types'

export const productsQuery = queryOptions({
  queryKey: ['products'],
  queryFn: ({ signal }) => api<Product[]>('/api/products', { signal }),
})

export function useCreateProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; code: string; description: string }) =>
      api<Product>('/api/products', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['licensing', 'stats'] })
    },
  })
}

export function useDeleteProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['licensing', 'stats'] })
    },
  })
}

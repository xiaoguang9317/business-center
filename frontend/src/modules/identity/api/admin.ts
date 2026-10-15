import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { Permission, Role, User } from '@/modules/identity/types'

export const usersQuery = queryOptions({
  queryKey: ['admin', 'users'],
  queryFn: ({ signal }) => api<User[]>('/api/users', { signal }),
})

export const rolesQuery = queryOptions({
  queryKey: ['admin', 'roles'],
  queryFn: ({ signal }) => api<Role[]>('/api/roles', { signal }),
})

export const permissionsQuery = queryOptions({
  queryKey: ['permissions'],
  queryFn: ({ signal }) => api<Permission[]>('/api/permissions', { signal }),
  staleTime: Infinity,
})

/** Users and roles reference each other (role chips, user counts) — refresh both. */
function useInvalidateAdmin() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['admin'] })
}

export type NewUser = { username: string; name: string; password: string; role_ids: string[] }
export type UserPatch = { name?: string; active?: boolean; role_ids?: string[] }

export function useCreateUser() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: (body: NewUser) => api<User>('/api/users', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useUpdateUser() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({ id, ...body }: UserPatch & { id: string }) => api<User>(`/api/users/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  })
}

export function useResetPassword() {
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      api<void>(`/api/users/${id}/password`, { method: 'POST', body: { password } }),
  })
}

/** Turns another user's 2FA off (lost phone) and signs them out everywhere. */
export function useResetTwoFactor() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/users/${id}/2fa`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export function useDeleteUser() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/users/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

export type RoleInput = { name: string; description: string; permissions: string[] }

export function useSaveRole() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({ id, ...body }: RoleInput & { id?: string }) =>
      id ? api<Role>(`/api/roles/${id}`, { method: 'PATCH', body }) : api<Role>('/api/roles', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

export function useDeleteRole() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/roles/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  })
}

/** Groups the catalog by its `group` field, keeping catalog order. */
export function groupPermissions(perms: Permission[]): [string, Permission[]][] {
  const out = new Map<string, Permission[]>()
  for (const p of perms) out.set(p.group, [...(out.get(p.group) ?? []), p])
  return [...out]
}

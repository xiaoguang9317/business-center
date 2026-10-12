import { useMutation } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { LoginResponse, User } from '@/modules/identity/types'

export const authConfig = () => api<{ registration: boolean }>('/api/auth/config')

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (body: { name: string }) => api<User>('/api/auth/profile', { method: 'PATCH', body }),
  })
}

/** Returns a fresh session: the server signs out every other session of this user. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      api<LoginResponse>('/api/auth/password', { method: 'POST', body }),
  })
}

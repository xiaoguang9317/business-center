import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { LoginResponse, User } from '@/modules/identity/types'

export type TwoFactorStatus = { enabled: boolean; recovery_codes_left: number }
export type TwoFactorSetup = { secret: string; uri: string }
/** Enabling signs out every other session and returns a fresh one for this browser. */
export type TwoFactorEnabled = LoginResponse & { recovery_codes: string[] }

export const twoFactorQuery = queryOptions({
  queryKey: ['auth', '2fa'],
  queryFn: ({ signal }) => api<TwoFactorStatus>('/api/auth/2fa', { signal }),
})

function useInvalidateStatus() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: twoFactorQuery.queryKey })
}

/** Step 1: password check; returns the secret for the authenticator app (2FA isn't on yet). */
export function useTwoFactorSetup() {
  return useMutation({
    mutationFn: (password: string) => api<TwoFactorSetup>('/api/auth/2fa/setup', { method: 'POST', body: { password } }),
  })
}

/** Step 2: confirm with a code; turns 2FA on. Store the returned session! */
export function useTwoFactorEnable() {
  const invalidate = useInvalidateStatus()
  return useMutation({
    mutationFn: (code: string) => api<TwoFactorEnabled>('/api/auth/2fa/enable', { method: 'POST', body: { code } }),
    onSuccess: invalidate,
  })
}

export function useTwoFactorDisable() {
  const invalidate = useInvalidateStatus()
  return useMutation({
    mutationFn: (body: { password: string; code: string }) => api<User>('/api/auth/2fa/disable', { method: 'POST', body }),
    onSuccess: invalidate,
  })
}

/** Replaces the recovery codes (the old ones stop working). */
export function useNewRecoveryCodes() {
  const invalidate = useInvalidateStatus()
  return useMutation({
    mutationFn: (code: string) => api<{ recovery_codes: string[] }>('/api/auth/2fa/recovery-codes', { method: 'POST', body: { code } }),
    onSuccess: invalidate,
  })
}

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { VerifyReason, VerifyResult } from '@/modules/licensing/types'
import { t } from '@/modules/licensing/i18n'

export function useVerify() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: { payload: string; license_key: string; product?: string } | { token: string }) =>
      'token' in req
        ? api<VerifyResult>('/api/verify/token', { method: 'POST', body: req })
        : api<VerifyResult>('/api/verify', { method: 'POST', body: req }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['licensing', 'stats'] }),
  })
}

const REASONS: VerifyReason[] = [
  'valid', 'malformed', 'unknown_key', 'payload_mismatch', 'product_mismatch', 'bad_signature', 'unknown_signer', 'revoked', 'expired',
]

/** Human label for a verification result, in the current language. */
export const reasonLabel = (r: string) => (REASONS.includes(r as VerifyReason) ? t(`reason.${r as VerifyReason}`) : r)

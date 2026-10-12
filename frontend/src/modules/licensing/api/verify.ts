import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/core/api/client'
import type { VerifyReason, VerifyResult } from '@/modules/licensing/types'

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

export const REASON_LABELS: Record<VerifyReason, string> = {
  valid: 'Valid',
  malformed: 'Malformed input',
  unknown_key: 'Unknown key',
  payload_mismatch: 'Payload mismatch',
  product_mismatch: 'Wrong product',
  bad_signature: 'Bad signature',
  unknown_signer: 'Unknown signer',
  revoked: 'Revoked',
  expired: 'Expired',
}

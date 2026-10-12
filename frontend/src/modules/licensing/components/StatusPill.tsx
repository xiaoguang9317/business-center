import { AlertTriangle, Ban, Check, Clock, type LucideIcon } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import type { LicenseState } from '@/modules/licensing/types'

const STATE: Record<LicenseState, [LucideIcon, string]> = {
  active: [Check, 'Active'],
  expired: [Clock, 'Expired'],
  revoked: [Ban, 'Revoked'],
}

export function StatusPill({ state }: { state: LicenseState }) {
  const [Icon, label] = STATE[state] ?? [AlertTriangle, state]
  return (
    <span className={cn('pill', state)}>
      <Icon />
      {label}
    </span>
  )
}

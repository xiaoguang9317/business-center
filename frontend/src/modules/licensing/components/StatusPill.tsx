import { AlertTriangle, Ban, Check, Clock, type LucideIcon } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import type { LicenseState } from '@/modules/licensing/types'
import { useT } from '@/modules/licensing/i18n'

const STATE: Record<LicenseState, LucideIcon> = {
  active: Check,
  expired: Clock,
  revoked: Ban,
}

export function StatusPill({ state }: { state: LicenseState }) {
  const t = useT()
  const Icon = STATE[state] ?? AlertTriangle
  const label = state in STATE ? t(`state.${state}`) : state
  return (
    <span className={cn('pill', state)}>
      <Icon />
      {label}
    </span>
  )
}

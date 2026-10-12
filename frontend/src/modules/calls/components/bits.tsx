import type { CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/modules/calls/lib/people'
import { STATUS_LABELS } from '@/modules/calls/lib/status'
import type { InterviewStatus } from '@/modules/calls/types'

export function InterviewStatusPill({ status }: { status: InterviewStatus }) {
  return <span className={cn('pill', status)}>{STATUS_LABELS[status] ?? status}</span>
}

/** Colored dot + name; the name always accompanies the color. */
export function PersonName({ name, color, className }: { name: string; color: number | null | undefined; className?: string }) {
  if (!name) return <span className="muted">—</span>
  return (
    <span className={cn('person-name', className)}>
      <span className="pdot" style={{ '--c': personColor(color) } as CSSProperties} />
      {name}
    </span>
  )
}

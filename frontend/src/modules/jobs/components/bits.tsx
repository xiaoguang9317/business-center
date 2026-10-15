import type { CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/core/lib/palette'
import { stageLabel } from '@/modules/jobs/lib/stages'
import type { Stage } from '@/modules/jobs/types'

export function StagePill({ stage }: { stage: Stage }) {
  return <span className={cn('pill', `stage-${stage}`)}>{stageLabel(stage)}</span>
}

/** Colored dot + profile name; the name always accompanies the color. */
export function ProfileName({ name, color, className }: { name: string; color: number | null | undefined; className?: string }) {
  if (!name) return <span className="muted">—</span>
  return (
    <span className={cn('jobs-person', className)}>
      <span className="pdot" style={{ '--c': personColor(color) } as CSSProperties} />
      <span className="truncate">{name}</span>
    </span>
  )
}

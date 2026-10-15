import { createElement, type CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/core/lib/palette'
import { iconFor } from '@/modules/time/lib/icons'
import type { Category } from '@/modules/time/types'

/** The category's icon on a soft disc of its color. */
export function CategoryIcon({ category, size = 34, className }: { category: Pick<Category, 'icon' | 'color'>; size?: number; className?: string }) {
  return (
    <span className={cn('tm-ico', className)} style={{ '--c': personColor(category.color), width: size, height: size } as CSSProperties} aria-hidden="true">
      {createElement(iconFor(category.icon), { size: Math.round(size * 0.5) })}
    </span>
  )
}

/** A thin progress bar toward the daily goal (fills, then glows when reached). */
export function GoalBar({ value, goal, color }: { value: number; goal: number; color: number }) {
  const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0
  return (
    <span className={cn('tm-goal', pct >= 100 && 'done')} style={{ '--c': personColor(color) } as CSSProperties} aria-hidden="true">
      <i style={{ width: `${pct}%` }} />
    </span>
  )
}

import type { CSSProperties } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Retro Grid" (its CSS version): a perspective grid floor that
 * scrolls toward the viewer, fading into the distance. Fills its parent
 * (which needs `position: relative; overflow: hidden`).
 */
export function RetroGrid({ className, angle = 65, cellSize = 56, opacity = 0.5, lightLineColor = 'rgba(37, 99, 235, .35)', darkLineColor = 'rgba(56, 189, 248, .32)' }: {
  className?: string
  angle?: number
  cellSize?: number
  opacity?: number
  lightLineColor?: string
  darkLineColor?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cnm('magic-retro pointer-events-none absolute size-full overflow-hidden [perspective:200px]', className)}
      style={{ '--grid-angle': `${angle}deg`, '--cell-size': `${cellSize}px`, '--opacity': opacity, '--light-line': lightLineColor, '--dark-line': darkLineColor } as CSSProperties}
    >
      <div className="absolute inset-0 [transform:rotateX(var(--grid-angle))]">
        <div className="magic-retro-lines" />
      </div>
      {/* fade toward the horizon */}
      <div className="magic-retro-fade absolute inset-0" />
    </div>
  )
}

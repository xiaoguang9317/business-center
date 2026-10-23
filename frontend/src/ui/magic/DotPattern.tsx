import { useId, useState, type CSSProperties } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Dot Pattern" (with glow): a grid of small dots filling the
 * parent, a scattering of which slowly twinkle. The grid is one SVG pattern
 * and the twinkles a few dozen CSS-animated dots, so it stays light on long
 * pages. Dot colour comes from `color` (the text colour), e.g. a theme token.
 */
export function DotPattern({ className, gap = 18, radius = 1, glow = true, twinkles = 36, color = 'currentColor' }: {
  className?: string
  gap?: number
  radius?: number
  glow?: boolean
  twinkles?: number
  color?: string
}) {
  const id = useId().replace(/:/g, '')
  // where the twinkling dots sit (as % of the area, snapped to the grid's rhythm), picked once
  const [stars] = useState(() =>
    Array.from({ length: twinkles }, () => ({
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      delay: `${(Math.random() * 6).toFixed(2)}s`,
      duration: `${(3 + Math.random() * 4).toFixed(2)}s`,
    })),
  )
  return (
    <div aria-hidden="true" className={cnm('pointer-events-none absolute inset-0 overflow-hidden', className)} style={{ color }}>
      <svg className="absolute inset-0 size-full">
        <defs>
          <pattern id={`dots-${id}`} width={gap} height={gap} patternUnits="userSpaceOnUse">
            <circle cx={radius} cy={radius} r={radius} fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#dots-${id})`} />
      </svg>
      {glow &&
        stars.map((s, i) => (
          <span
            key={i}
            className="magic-dot-glow"
            style={{ left: s.left, top: s.top, animationDelay: s.delay, animationDuration: s.duration } as CSSProperties}
          />
        ))}
    </div>
  )
}

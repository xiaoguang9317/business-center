import { useState, type CSSProperties } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Dot Pattern" (with glow): a grid of small dots filling the
 * parent, a scattering of which slowly twinkle. The grid is one tiled gradient
 * and the twinkles a few CSS-animated dots, so it stays light on long
 * pages. Dot colour comes from `color` (the text colour), e.g. a theme token.
 *
 * With `fade`, the grid fades out from the top centre (a mask on the static
 * SVG only) and the twinkles are placed inside that glow, each with its own
 * dimmed peak, so nothing animated sits under a mask: masking animated layers
 * re-composites the whole area every frame, which is what made pages stutter.
 */
export function DotPattern({ className, gap = 18, radius = 1, glow = true, twinkles = 16, color = 'currentColor', fade = false }: {
  className?: string
  gap?: number
  radius?: number
  glow?: boolean
  twinkles?: number
  color?: string
  fade?: boolean
}) {
  // where the twinkling dots sit, and how bright each gets (dimmer toward the faded edge), picked once
  const [stars] = useState(() => {
    const out: { left: string; top: string; delay: string; duration: string; peak: number }[] = []
    for (let tries = 0; out.length < twinkles && tries < twinkles * 20; tries++) {
      const x = Math.random(), y = Math.random()
      // the same ellipse as the .magic-dot-fade mask: 70% wide, from the top centre, solid to 30%, gone at 78%
      const d = fade ? Math.hypot((x - 0.5) / 0.35, y) : 0
      const peak = fade ? Math.min(1, Math.max(0, (0.78 - d) / 0.48)) : 1
      if (peak < 0.2) continue
      out.push({ left: `${x * 100}%`, top: `${y * 100}%`, delay: `${(Math.random() * 6).toFixed(2)}s`, duration: `${(3 + Math.random() * 4).toFixed(2)}s`, peak: Number(peak.toFixed(2)) })
    }
    return out
  })
  return (
    <div aria-hidden="true" className={cnm('pointer-events-none absolute inset-0 overflow-hidden', className)} style={{ color }}>
      {/* the grid: one tiled CSS gradient (an SVG <pattern> this wide was slow to re-raster while scrolling) */}
      <div
        className={cnm('absolute inset-0', fade && 'magic-dot-fade')}
        style={{ backgroundImage: `radial-gradient(circle at ${radius}px ${radius}px, currentColor ${radius}px, transparent ${radius + 0.5}px)`, backgroundSize: `${gap}px ${gap}px` }}
      />
      {glow &&
        stars.map((s, i) => (
          <span
            key={i}
            className="magic-dot-glow"
            style={{ left: s.left, top: s.top, opacity: s.peak, '--delay': s.delay, '--duration': s.duration } as CSSProperties}
          />
        ))}
    </div>
  )
}

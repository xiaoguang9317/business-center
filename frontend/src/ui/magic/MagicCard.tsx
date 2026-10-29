import { useEffect, useRef, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'
import { cnm, MAGIC } from './utils'

/**
 * Magic UI "Magic Card" (gradient mode): a spotlight that follows the pointer
 * over the card, and a border that lights up in a blue → cyan gradient
 * around it. Adapted to this app: colours come from the theme tokens
 * (--surface, --border), the content can carry its own layout classes
 * (contentClassName), and it renders as a div.
 *
 * Built to stay cheap on big cards (charts): the glow and the lit border are
 * two overlay layers of their own, and the pointer position is written only
 * to those layers (once per frame), so moving the pointer never repaints or
 * restyles the card's content.
 */
export function MagicCard({
  children,
  className,
  contentClassName,
  overlay,
  gradientSize = 220,
  gradientColor = 'color-mix(in srgb, var(--accent) 14%, transparent)',
  gradientFrom = MAGIC.blue,
  gradientTo = MAGIC.cyan,
  ...rest
}: {
  children?: ReactNode
  className?: string
  contentClassName?: string
  /** drawn over the card's edge, e.g. a BorderBeam */
  overlay?: ReactNode
  gradientSize?: number
  gradientColor?: string
  gradientFrom?: string
  gradientTo?: string
} & Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'>) {
  const root = useRef<HTMLDivElement>(null)
  const spot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current!
    const layers = [spot.current!, ring.current!]
    let raf = 0
    let x = 0
    let y = 0
    const place = () => {
      raf = 0
      for (const l of layers) l.style.setProperty('--mx', `${x}px`), l.style.setProperty('--my', `${y}px`)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const r = el.getBoundingClientRect()
      x = e.clientX - r.left
      y = e.clientY - r.top
      if (!raf) raf = requestAnimationFrame(place)
    }
    el.addEventListener('pointermove', move, { passive: true })
    return () => {
      el.removeEventListener('pointermove', move)
      cancelAnimationFrame(raf)
    }
  }, [])

  const vars = { '--g-size': `${gradientSize}px`, '--g-color': gradientColor, '--g-from': gradientFrom, '--g-to': gradientTo } as CSSProperties

  return (
    <div {...rest} ref={root} className={cnm('magic-card group relative isolate', className)} style={vars}>
      <div ref={spot} aria-hidden="true" className="magic-card-spot" />
      <div ref={ring} aria-hidden="true" className="magic-card-ring" />
      <div className={cnm('relative z-10', contentClassName)}>{children}</div>
      {overlay}
    </div>
  )
}

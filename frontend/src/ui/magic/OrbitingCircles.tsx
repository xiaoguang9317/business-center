import { Children, type CSSProperties, type ReactNode } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Orbiting Circles": children spaced evenly on a circle of
 * `radius` px around the parent's centre, travelling round it (with a faint
 * path). The parent needs `position: relative` and a size; the items stay
 * upright as they go. Animation in ui/magic/magic.css.
 */
export function OrbitingCircles({ children, className, reverse = false, duration = 20, radius = 160, path = true, iconSize = 40, speed = 1 }: {
  children?: ReactNode
  className?: string
  reverse?: boolean
  duration?: number
  radius?: number
  path?: boolean
  iconSize?: number
  speed?: number
}) {
  const items = Children.toArray(children)
  const calculated = duration / speed
  return (
    <>
      {path && (
        <svg aria-hidden="true" className="magic-orbit-path pointer-events-none absolute inset-0 size-full" xmlns="http://www.w3.org/2000/svg" version="1.1">
          <circle className="stroke-1" cx="50%" cy="50%" r={radius} fill="none" />
        </svg>
      )}
      {items.map((child, i) => (
        <div
          key={i}
          style={{ '--duration': calculated, '--radius': radius, '--angle': (360 / items.length) * i, '--icon-size': `${iconSize}px` } as CSSProperties}
          className={cnm(
            'magic-orbit absolute flex size-(--icon-size) transform-gpu items-center justify-center rounded-full',
            reverse && '[animation-direction:reverse]',
            className,
          )}
        >
          {child}
        </div>
      ))}
    </>
  )
}

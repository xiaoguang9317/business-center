import { useState, type CSSProperties } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Meteors": streaks that fall across the parent at an angle
 * (the parent needs `position: relative; overflow: hidden`).
 */
export function Meteors({ number = 18, minDelay = 0.2, maxDelay = 1.2, minDuration = 3, maxDuration = 10, angle = 215, className }: {
  number?: number
  minDelay?: number
  maxDelay?: number
  minDuration?: number
  maxDuration?: number
  angle?: number
  className?: string
}) {
  // placed once, at random, when it first renders
  const [styles] = useState(() =>
    Array.from({ length: number }, () => ({
      '--angle': `${-angle}deg`,
      top: '-5%',
      left: `${Math.floor(Math.random() * 100)}%`,
      animationDelay: `${Math.random() * (maxDelay - minDelay) + minDelay}s`,
      animationDuration: `${Math.floor(Math.random() * (maxDuration - minDuration) + minDuration)}s`,
    })),
  )
  return (
    <>
      {styles.map((style, i) => (
        <span
          key={i}
          aria-hidden="true"
          style={style as CSSProperties}
          className={cnm('magic-meteor pointer-events-none absolute size-0.5 rotate-(--angle) rounded-full bg-sky-200/80 shadow-[0_0_6px_1px_#bae6fd40]', className)}
        >
          <div className="pointer-events-none absolute top-1/2 -z-10 h-px w-24 -translate-y-1/2 bg-linear-to-r from-sky-200/60 to-transparent" />
        </span>
      ))}
    </>
  )
}

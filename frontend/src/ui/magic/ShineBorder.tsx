import type { CSSProperties, HTMLAttributes } from 'react'
import { cnm, MAGIC } from './utils'

/**
 * Magic UI "Shine Border": a slow shine that travels around the parent's
 * border (the parent needs `position: relative` and a border radius).
 */
export function ShineBorder({
  borderWidth = 1,
  duration = 14,
  shineColor = [MAGIC.blue, MAGIC.cyan, MAGIC.emerald],
  className,
  style,
  ...props
}: HTMLAttributes<HTMLDivElement> & { borderWidth?: number; duration?: number; shineColor?: string | string[] }) {
  return (
    <div
      aria-hidden="true"
      style={
        {
          '--border-width': `${borderWidth}px`,
          '--duration': `${duration}s`,
          backgroundImage: `radial-gradient(transparent,transparent, ${Array.isArray(shineColor) ? shineColor.join(',') : shineColor},transparent,transparent)`,
          backgroundSize: '300% 300%',
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
          padding: 'var(--border-width)',
          ...style,
        } as CSSProperties
      }
      className={cnm('magic-shine pointer-events-none absolute inset-0 size-full rounded-[inherit] will-change-[background-position]', className)}
      {...props}
    />
  )
}

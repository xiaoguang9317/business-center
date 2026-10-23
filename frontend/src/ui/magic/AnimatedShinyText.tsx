import type { CSSProperties, ReactNode } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Animated Shiny Text": metallic text with a bright band of light
 * sweeping across it now and then. Animation in ui/magic/magic.css.
 */
export function AnimatedShinyText({ children, className, shimmerWidth = 140, delay = 0 }: {
  children?: ReactNode
  className?: string
  shimmerWidth?: number
  /** seconds before the first sweep */
  delay?: number
}) {
  return (
    <span className={cnm('magic-shiny', className)} style={{ '--shiny-width': `${shimmerWidth}px`, animationDelay: `${delay}s` } as CSSProperties}>
      {children}
    </span>
  )
}

import { motion, useMotionTemplate, useMotionValue } from 'motion/react'
import { useCallback, useEffect, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { cnm, MAGIC } from './utils'

/**
 * Magic UI "Magic Card" (gradient mode): a spotlight that follows the pointer
 * over the card, and a border that lights up in a blue → cyan gradient
 * around it. Adapted to this app: colours come from the theme tokens
 * (--surface, --border), the content can carry its own layout classes
 * (contentClassName), and it renders as a div or any element via `as`.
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
} & Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'style' | 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'>) {
  const mouseX = useMotionValue(-gradientSize)
  const mouseY = useMotionValue(-gradientSize)

  const reset = useCallback(() => {
    mouseX.set(-gradientSize)
    mouseY.set(-gradientSize)
  }, [mouseX, mouseY, gradientSize])

  // the pointer leaving the window (or the tab hiding) clears the spotlight
  useEffect(() => {
    const out = (e: PointerEvent) => {
      if (!e.relatedTarget) reset()
    }
    window.addEventListener('pointerout', out)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('pointerout', out)
      window.removeEventListener('blur', reset)
    }
  }, [reset])

  const border = useMotionTemplate`
    linear-gradient(var(--surface) 0 0) padding-box,
    radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientFrom}, ${gradientTo}, var(--border) 100%) border-box`
  const spot = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${gradientColor}, transparent 100%)`

  return (
    <motion.div
      {...rest}
      className={cnm('magic-card group relative isolate border border-transparent', className)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        mouseX.set(e.clientX - r.left)
        mouseY.set(e.clientY - r.top)
      }}
      onPointerLeave={reset}
      style={{ background: border }}
    >
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-px z-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: spot }} />
      <div className={cnm('relative z-10', contentClassName)}>{children}</div>
      {overlay}
    </motion.div>
  )
}

import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { cnm } from './utils'

/**
 * Magic UI "Text Animate" (blur-in, by line): each line rises in from a blur,
 * one after another. Lines are given as an array; each may hold any content
 * (e.g. an AnimatedShinyText). Reduced motion shows them at once.
 */
export function TextAnimate({ lines, className, lineClassName, delay = 0, stagger = 0.45, duration = 0.9 }: {
  lines: ReactNode[]
  className?: string
  lineClassName?: string
  delay?: number
  stagger?: number
  duration?: number
}) {
  const still = useReducedMotion()
  return (
    <span className={cnm('block', className)}>
      {lines.map((line, i) => (
        <motion.span
          key={i}
          className={cnm('block', lineClassName)}
          initial={still ? false : { opacity: 0, y: 14, filter: 'blur(12px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration, delay: delay + i * stagger, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {line}
        </motion.span>
      ))}
    </span>
  )
}

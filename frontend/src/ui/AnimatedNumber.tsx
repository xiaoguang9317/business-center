import { useRef } from 'react'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { useCountUp } from '@/core/lib/useCountUp'

/**
 * A number that counts up when it comes into view and glides to its new value
 * when it changes, lighting up while it moves. `format` turns the in-between
 * values into text (default: a whole number in the current language).
 */
export function AnimatedNumber({ value, format = (v) => nf.format(Math.round(v)), ms, className }: {
  value: number
  format?: (v: number) => string
  ms?: number
  className?: string
}) {
  const el = useRef<HTMLSpanElement>(null)
  const { shown, moving } = useCountUp(value, el, ms)
  return <span ref={el} className={cn('anum', moving && 'moving', className)}>{format(shown)}</span>
}

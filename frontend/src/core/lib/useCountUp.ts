import { useEffect, useRef, useState, type RefObject } from 'react'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const easeOut = (t: number) => 1 - (1 - t) ** 3

/**
 * A number that counts up to `value` once `ref` is on screen, then glides from
 * the old value to the new one whenever it changes (a live refresh, another
 * filter). `moving` is true while a change (not the first count-up) plays.
 * With reduced motion it jumps.
 */
export function useCountUp(value: number, ref: RefObject<Element | null>, ms = 900) {
  const [shown, setShown] = useState(0)
  const [seen, setSeen] = useState(false)
  const [moving, setMoving] = useState(false)
  const at = useRef(0) // the value on screen right now (an animation can be cut short)
  const first = useRef(true)

  // wait until it's scrolled into view, so the count-up is seen
  useEffect(() => {
    const node = ref.current
    if (!node || !('IntersectionObserver' in window)) {
      const id = requestAnimationFrame(() => setSeen(true))
      return () => cancelAnimationFrame(id)
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setSeen(true)
        io.disconnect()
      }
    })
    io.observe(node)
    return () => io.disconnect()
  }, [ref])

  useEffect(() => {
    if (!seen) return
    const from = at.current
    const dur = reducedMotion() || from === value ? 0 : ms
    const flash = !first.current && from !== value
    first.current = false
    const start = performance.now()
    let id = requestAnimationFrame(function step(now) {
      const p = dur ? Math.min((now - start) / dur, 1) : 1
      at.current = from + (value - from) * easeOut(p)
      setShown(at.current)
      setMoving(flash && p < 1)
      if (p < 1) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [value, seen, ms])

  // before it's been seen, show the real value (also what's printed or read aloud)
  return { shown: seen ? shown : value, moving }
}

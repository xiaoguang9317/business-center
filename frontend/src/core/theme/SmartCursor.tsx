import { useEffect, useRef } from 'react'
import { useTheme } from '@/core/theme/useTheme'

/*
 * The dark-mode cursor, kept quiet: a soft aura behind the pointer and a thin
 * ring that trails it. Over anything clickable the ring opens up in the accent
 * color; over a text field it steps aside; a press tightens it, a click leaves
 * one faint ripple, and at rest the ring breathes. Mouse/pen only, not with
 * reduced motion; the loop sleeps once everything has caught up.
 * (The pointer images themselves are CSS: --cursor-default / --cursor-pointer
 * in styles/dark.css.)
 */
export function SmartCursor() {
  const { theme } = useTheme()
  return theme === 'dark' ? <CursorLayer /> : null
}

function CursorLayer() {
  const aura = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const a = aura.current!, r = ring.current!
    const to = { x: -200, y: -200, in: false }
    const ringAt = { x: -200, y: -200 }
    const auraAt = { x: -200, y: -200 }
    let mode: 'idle' | 'link' | 'text' = 'idle'
    let down = false, raf = 0, restTimer = 0
    // the element under the pointer and its mode: getComputedStyle forces a style pass, so read it only
    // when the pointer moves onto another element, not on every move
    let over: Element | null = null

    const modeOf = (el: Element | null): typeof mode => {
      if (!(el instanceof Element)) return 'idle'
      const c = getComputedStyle(el).cursor
      return c.includes('pointer') ? 'link' : c.includes('text') ? 'text' : 'idle'
    }
    const paint = () => {
      r.dataset.mode = mode
      r.dataset.down = String(down)
      a.dataset.mode = mode
      r.style.opacity = a.style.opacity = to.in ? '' : '0'
    }
    const loop = () => {
      ringAt.x += (to.x - ringAt.x) * 0.28
      ringAt.y += (to.y - ringAt.y) * 0.28
      auraAt.x += (to.x - auraAt.x) * 0.12
      auraAt.y += (to.y - auraAt.y) * 0.12
      r.style.transform = `translate3d(${ringAt.x}px, ${ringAt.y}px, 0)`
      a.style.transform = `translate3d(${auraAt.x}px, ${auraAt.y}px, 0)`
      const still = Math.abs(to.x - auraAt.x) < 0.3 && Math.abs(to.y - auraAt.y) < 0.3 && Math.abs(to.x - ringAt.x) < 0.3 && Math.abs(to.y - ringAt.y) < 0.3
      raf = still ? 0 : requestAnimationFrame(loop)
    }
    const wake = () => { if (!raf) raf = requestAnimationFrame(loop) }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      to.x = e.clientX
      to.y = e.clientY
      if (!to.in) {
        // appear where the pointer is, not glide in from the corner
        to.in = true
        ringAt.x = auraAt.x = to.x
        ringAt.y = auraAt.y = to.y
      }
      // the ring breathes once the pointer has rested a moment
      r.dataset.rest = 'false'
      clearTimeout(restTimer)
      restTimer = window.setTimeout(() => { r.dataset.rest = 'true' }, 900)
      const target = e.target as Element
      const m = target === over ? mode : modeOf(target)
      over = target
      if (m !== mode || r.style.opacity === '0') { mode = m; paint() }
      wake()
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      down = true
      paint()
      const ripple = document.createElement('div')
      ripple.className = 'cx-ripple'
      ripple.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`
      a.parentElement?.appendChild(ripple)
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true })
    }
    const onUp = () => { down = false; paint() }
    const onLeave = () => { to.in = false; paint() }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    paint()
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(restTimer)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <div className="cx-layer" aria-hidden="true">
      <div ref={aura} className="cx-aura" />
      <div ref={ring} className="cx-ring" />
    </div>
  )
}

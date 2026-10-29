import { useEffect, useRef } from 'react'
import { cnm } from './utils'

type Dot = { x: number; y: number; tx: number; ty: number; size: number; alpha: number; target: number; dx: number; dy: number; pull: number }

const rgb = (hex: string) => {
  let h = hex.replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * Magic UI "Particles": a field of drifting dots that lean toward the
 * pointer. Same behaviour as Magic UI's (quantity, staticity, ease, size,
 * vx/vy), with one animation loop that pauses off screen and stops for
 * reduced motion. Fills its parent (which needs `position: relative`).
 */
export function Particles({ className, quantity = 80, staticity = 50, ease = 50, size = 0.5, color = '#ffffff', vx = 0, vy = 0 }: {
  className?: string
  quantity?: number
  staticity?: number
  ease?: number
  size?: number
  color?: string
  vx?: number
  vy?: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const host = box.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!host || !cv || !ctx) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const [r, g, b] = rgb(color)
    const mouse = { x: 0, y: 0 }
    let w = 0
    let h = 0
    let dots: Dot[] = []
    let raf = 0
    let visible = true
    // 30 frames a second is plenty for slow drifting dots, and halves the canvas uploads
    let last = 0

    const make = (): Dot => ({
      x: Math.random() * w,
      y: Math.random() * h,
      tx: 0,
      ty: 0,
      size: Math.floor(Math.random() * 2) + size,
      alpha: 0,
      target: Number((Math.random() * 0.6 + 0.1).toFixed(1)),
      dx: (Math.random() - 0.5) * 0.1,
      dy: (Math.random() - 0.5) * 0.1,
      pull: 0.1 + Math.random() * 4,
    })
    const draw = (d: Dot) => {
      ctx.translate(d.tx, d.ty)
      ctx.beginPath()
      ctx.arc(d.x, d.y, d.size, 0, 2 * Math.PI)
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${d.alpha})`
      ctx.fill()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const resize = () => {
      w = host.offsetWidth
      h = host.offsetHeight
      cv.width = w * dpr
      cv.height = h * dpr
      cv.style.width = `${w}px`
      cv.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dots = Array.from({ length: quantity }, make)
      if (still) {
        ctx.clearRect(0, 0, w, h)
        for (const d of dots) {
          d.alpha = d.target
          draw(d)
        }
      }
    }
    const tick = (now = performance.now()) => {
      if (now - last < 32) {
        raf = visible ? requestAnimationFrame(tick) : 0
        return
      }
      last = now
      ctx.clearRect(0, 0, w, h)
      dots.forEach((d, i) => {
        // fade in, and out near the edges
        const edge = Math.min(d.x + d.tx - d.size, w - d.x - d.tx - d.size, d.y + d.ty - d.size, h - d.y - d.ty - d.size)
        const near = edge / 20
        d.alpha = near > 1 ? Math.min(d.alpha + 0.02, d.target) : d.target * Math.max(near, 0)
        d.x += d.dx + vx
        d.y += d.dy + vy
        d.tx += (mouse.x / (staticity / d.pull) - d.tx) / ease
        d.ty += (mouse.y / (staticity / d.pull) - d.ty) / ease
        draw(d)
        if (d.x < -d.size || d.x > w + d.size || d.y < -d.size || d.y > h + d.size) dots[i] = make()
      })
      raf = visible ? requestAnimationFrame(tick) : 0
    }
    const move = (e: MouseEvent) => {
      const rect = cv.getBoundingClientRect()
      const x = e.clientX - rect.left - w / 2
      const y = e.clientY - rect.top - h / 2
      if (Math.abs(x) < w / 2 && Math.abs(y) < h / 2) [mouse.x, mouse.y] = [x, y]
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible && !raf && !still) raf = requestAnimationFrame(tick)
    })
    io.observe(host)
    if (!still) {
      window.addEventListener('mousemove', move)
      raf = requestAnimationFrame(tick)
    }
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('mousemove', move)
    }
  }, [quantity, staticity, ease, size, color, vx, vy])

  return (
    <div ref={box} aria-hidden="true" className={cnm('pointer-events-none absolute inset-0', className)}>
      <canvas ref={canvas} className="size-full" />
    </div>
  )
}

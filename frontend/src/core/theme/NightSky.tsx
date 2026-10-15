import { useEffect, useRef } from 'react'
import { useTheme } from '@/core/theme/useTheme'

/*
 * The dark-mode backdrop: a night sky behind the whole app — gradient sky,
 * Milky Way band, aurora, the moon (CSS, see night-sky.css) and a canvas of
 * twinkling stars with the odd shooting star. Fixed, behind everything,
 * ignores the pointer. With reduced motion the stars are drawn once, still.
 */
export function NightSky() {
  const { theme } = useTheme()
  if (theme !== 'dark') return null
  return (
    <>
      <div className="night-sky" aria-hidden="true">
        <div className="ns-milkyway" />
        <div className="ns-aurora" />
        <StarCanvas />
        <div className="ns-moon">
          <i className="ns-crater c1" />
          <i className="ns-crater c2" />
          <i className="ns-crater c3" />
          <i className="ns-crater c4" />
        </div>
        <div className="ns-horizon" />
      </div>
      <CursorAura />
    </>
  )
}

type Star = { x: number; y: number; r: number; a: number; tw: number; sp: number; ph: number; sprite: number }
type Meteor = { x: number; y: number; vx: number; vy: number; len: number; life: number; age: number }

const TINTS = ['255,255,255', '190,210,255', '255,232,200'] // white, blue, warm
const FPS = 30

/** A soft round star, pre-rendered once per tint and scaled by drawImage. */
function sprite(rgb: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16)
  grad.addColorStop(0, `rgba(${rgb},1)`)
  grad.addColorStop(0.18, `rgba(${rgb},.85)`)
  grad.addColorStop(0.45, `rgba(${rgb},.18)`)
  grad.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 32)
  return c
}

/** Normal-ish random number in (-1, 1), for stars that crowd the Milky Way. */
const gauss = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1

function makeStars(w: number, h: number): Star[] {
  const stars: Star[] = []
  const n = Math.min(700, Math.round((w * h) / 2600))
  // the Milky Way: a diagonal band from bottom-left to top-right
  const band = (t: number) => ({ x: t * w, y: h * (0.95 - 0.85 * t) })
  for (let i = 0; i < n; i++) {
    let x: number, y: number
    if (i % 3 === 0) {
      const p = band(Math.random())
      x = p.x + gauss() * 120
      y = p.y + gauss() * 120
    } else {
      x = Math.random() * w
      y = Math.random() * h
    }
    const big = Math.random() < 0.06
    const tint = Math.random()
    stars.push({
      x, y,
      r: big ? 1.6 + Math.random() * 1.6 : 0.5 + Math.random() * 1.1,
      a: big ? 0.75 + Math.random() * 0.25 : 0.25 + Math.random() * 0.55,
      tw: Math.random() < 0.15 ? 0.6 : 0.25, // how deep it twinkles
      sp: 0.6 + Math.random() * 2.2,
      ph: Math.random() * Math.PI * 2,
      sprite: tint < 0.7 ? 0 : tint < 0.88 ? 1 : 2,
    })
  }
  return stars
}

function StarCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const sprites = TINTS.map(sprite)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, stars: Star[] = [], meteors: Meteor[] = []
    let raf = 0, last = 0, nextMeteor = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      stars = makeStars(w, h)
      draw(performance.now())
    }

    const spawn = (now: number) => {
      const fromLeft = Math.random() < 0.5
      const angle = (fromLeft ? 25 : 155) * (Math.PI / 180) + (Math.random() - 0.5) * 0.35
      const speed = 700 + Math.random() * 600
      meteors.push({
        x: fromLeft ? Math.random() * w * 0.6 : w * 0.4 + Math.random() * w * 0.6,
        y: Math.random() * h * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        len: 110 + Math.random() * 140,
        life: 0.7 + Math.random() * 0.6,
        age: 0,
      })
      nextMeteor = now + 3500 + Math.random() * 7000
    }

    const draw = (now: number) => {
      const t = now / 1000
      ctx.clearRect(0, 0, w, h)
      for (const s of stars) {
        const a = still ? s.a : s.a * (1 - s.tw / 2 + (s.tw / 2) * Math.sin(t * s.sp + s.ph))
        const d = s.r * 6
        ctx.globalAlpha = a
        ctx.drawImage(sprites[s.sprite], s.x - d / 2, s.y - d / 2, d, d)
      }
      ctx.globalAlpha = 1
      for (const m of meteors) {
        const k = m.age / m.life
        const fade = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85 // ease in, long fade out
        const sp = Math.hypot(m.vx, m.vy)
        const tx = m.x - (m.vx / sp) * m.len
        const ty = m.y - (m.vy / sp) * m.len
        const g = ctx.createLinearGradient(m.x, m.y, tx, ty)
        g.addColorStop(0, `rgba(255,255,255,${0.95 * fade})`)
        g.addColorStop(0.3, `rgba(190,215,255,${0.45 * fade})`)
        g.addColorStop(1, 'rgba(190,215,255,0)')
        ctx.strokeStyle = g
        ctx.lineWidth = 1.6
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(tx, ty)
        ctx.stroke()
        ctx.globalAlpha = fade
        ctx.drawImage(sprites[1], m.x - 7, m.y - 7, 14, 14)
        ctx.globalAlpha = 1
      }
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (now - last < 1000 / FPS) return
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (now >= nextMeteor) spawn(now)
      for (const m of meteors) {
        m.x += m.vx * dt
        m.y += m.vy * dt
        m.age += dt
      }
      meteors = meteors.filter((m) => m.age < m.life)
      draw(now)
    }

    let timer = 0
    const onResize = () => {
      clearTimeout(timer)
      timer = window.setTimeout(resize, 150)
    }
    resize()
    window.addEventListener('resize', onResize)
    if (!still) {
      nextMeteor = performance.now() + 1500
      raf = requestAnimationFrame(frame)
    }
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return <canvas ref={ref} className="ns-stars" />
}

/*
 * The cursor in the night sky, kept quiet: a soft moonlight aura behind the
 * pointer and a thin ring that trails it. Over anything clickable the ring
 * opens up in the accent color; over a text field it steps aside; a press
 * tightens it and a click leaves one faint ripple. Now and then, as it
 * moves, the pointer sheds one tiny twinkling star; at rest the ring breathes. Mouse/pen only, not with
 * reduced motion; the loop sleeps once everything has caught up.
 * (The pointer images themselves are CSS: --cursor-default / --cursor-pointer.)
 */
function CursorAura() {
  const aura = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const a = aura.current!, r = ring.current!
    const to = { x: -200, y: -200, in: false }
    const ringAt = { x: -200, y: -200 }
    const auraAt = { x: -200, y: -200 }
    let mode: 'idle' | 'link' | 'text' = 'idle'
    let down = false, raf = 0
    let travelled = 0, lastStar = 0, px = -1, py = -1, restTimer = 0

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
      // one tiny star every ~90px of travel, never more than one per 140ms
      if (px >= 0) travelled += Math.hypot(to.x - px, to.y - py)
      px = to.x
      py = to.y
      const now = performance.now()
      if (travelled > 90 && now - lastStar > 140) {
        travelled = 0
        lastStar = now
        const star = document.createElement('i')
        star.className = 'ns-twinkle'
        star.style.left = `${to.x + (Math.random() - 0.5) * 18}px`
        star.style.top = `${to.y + (Math.random() - 0.5) * 18}px`
        star.style.setProperty('--tw-rot', `${Math.round(Math.random() * 90)}deg`)
        a.parentElement?.appendChild(star)
        star.addEventListener('animationend', () => star.remove(), { once: true })
      }
      // the ring breathes once the pointer has rested a moment
      r.dataset.rest = 'false'
      clearTimeout(restTimer)
      restTimer = window.setTimeout(() => { r.dataset.rest = 'true' }, 900)
      const m = modeOf(e.target as Element)
      if (m !== mode || r.style.opacity === '0') { mode = m; paint() }
      wake()
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      down = true
      paint()
      const ripple = document.createElement('div')
      ripple.className = 'ns-ripple'
      ripple.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`
      a.parentElement?.appendChild(ripple)
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true })
    }
    const onUp = () => { down = false; paint() }
    const onLeave = () => { to.in = false; px = py = -1; paint() }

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
    <div className="ns-cursor" aria-hidden="true">
      <div ref={aura} className="ns-aura" />
      <div ref={ring} className="ns-ring" />
    </div>
  )
}

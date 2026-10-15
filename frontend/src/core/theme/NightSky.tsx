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
      <CursorStardust />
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

type Dust = { x: number; y: number; vx: number; vy: number; r: number; life: number; age: number; sprite: number; star: boolean; spin: number }
type Ring = { x: number; y: number; age: number }

/*
 * The cursor in the night sky: a soft moonlight glow that eases after the
 * pointer, a trail of stardust that drifts down and fades, and a starburst on
 * click. Drawn on its own canvas above the page (it never takes the pointer),
 * only for a mouse/pen, and not with reduced motion. The loop sleeps when
 * nothing moves.
 */
function CursorStardust() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const sprites = TINTS.map(sprite)
    let w = 0, h = 0, raf = 0, last = 0
    let dust: Dust[] = [], rings: Ring[] = []
    const mouse = { x: -100, y: -100, in: false }
    const glow = { x: -100, y: -100, a: 0 }
    let px = -1, py = -1

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const add = (x: number, y: number, vx: number, vy: number, big = false) => {
      const tint = Math.random()
      dust.push({
        x, y, vx, vy,
        r: big ? 2.4 + Math.random() * 2.2 : 1.1 + Math.random() * 1.7,
        life: 0.8 + Math.random() * 0.8,
        age: 0,
        sprite: tint < 0.55 ? 1 : tint < 0.85 ? 0 : 2,
        star: big || Math.random() < 0.3,
        spin: Math.random() * Math.PI,
      })
      if (dust.length > 400) dust.splice(0, dust.length - 400)
    }

    const wake = () => {
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      mouse.x = e.clientX
      mouse.y = e.clientY
      if (!mouse.in) {
        mouse.in = true
        glow.x = mouse.x
        glow.y = mouse.y
      }
      if (px >= 0) {
        const dist = Math.hypot(mouse.x - px, mouse.y - py)
        const n = Math.min(8, Math.ceil(dist / 4))
        for (let i = 0; i < n; i++) {
          const k = Math.random()
          add(px + (mouse.x - px) * k + (Math.random() - 0.5) * 10, py + (mouse.y - py) * k + (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 30, 10 + Math.random() * 30)
        }
      }
      px = mouse.x
      py = mouse.y
      wake()
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3
        const sp = 70 + Math.random() * 150
        add(e.clientX, e.clientY, Math.cos(a) * sp, Math.sin(a) * sp, i % 3 === 0)
      }
      rings.push({ x: e.clientX, y: e.clientY, age: 0 })
      wake()
    }
    const onLeave = () => {
      mouse.in = false
      px = py = -1
      wake()
    }

    // a four-point sparkle for the bigger grains
    const sparkle = (x: number, y: number, r: number, rot: number, rgb: string, a: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rot)
      ctx.fillStyle = `rgba(${rgb},${a})`
      ctx.beginPath()
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2)
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r * 2.6)
        ctx.quadraticCurveTo(-r * 0.18, r * 0.18, 0, 0)
      }
      ctx.fill()
      ctx.restore()
    }

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'

      // moonlight glow: eases after the pointer, fades in/out with it
      glow.x += (mouse.x - glow.x) * Math.min(1, dt * 12)
      glow.y += (mouse.y - glow.y) * Math.min(1, dt * 12)
      glow.a += ((mouse.in ? 1 : 0) - glow.a) * Math.min(1, dt * 6)
      if (glow.a > 0.01) {
        const g = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, 34)
        g.addColorStop(0, `rgba(190,210,255,${0.3 * glow.a})`)
        g.addColorStop(0.5, `rgba(140,170,255,${0.08 * glow.a})`)
        g.addColorStop(1, 'rgba(140,170,255,0)')
        ctx.fillStyle = g
        ctx.fillRect(glow.x - 34, glow.y - 34, 68, 68)
      }

      for (const d of dust) {
        d.age += dt
        d.vx *= 1 - dt * 2.2
        d.vy = d.vy * (1 - dt * 2.2) + 40 * dt // drag, then a gentle fall
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.spin += dt * 2
        const k = d.age / d.life
        const a = Math.min(1, (1 - k) * 1.3) * (0.75 + 0.25 * Math.sin(d.age * 22 + d.spin)) // fade + twinkle
        if (d.star) sparkle(d.x, d.y, d.r * (1 - k * 0.5), d.spin, TINTS[d.sprite], a)
        const s = d.r * 7
        ctx.globalAlpha = a
        ctx.drawImage(sprites[d.sprite], d.x - s / 2, d.y - s / 2, s, s)
        ctx.globalAlpha = 1
      }
      dust = dust.filter((d) => d.age < d.life)

      for (const r of rings) {
        r.age += dt
        const k = r.age / 0.55
        ctx.strokeStyle = `rgba(190,210,255,${0.5 * (1 - k)})`
        ctx.lineWidth = 1.5 * (1 - k) + 0.3
        ctx.beginPath()
        ctx.arc(r.x, r.y, 6 + k * 34, 0, Math.PI * 2)
        ctx.stroke()
      }
      rings = rings.filter((r) => r.age < 0.55)
      ctx.globalCompositeOperation = 'source-over'

      // sleep once the dust has settled and the glow is still
      const settled = Math.abs(mouse.x - glow.x) < 0.5 && Math.abs(mouse.y - glow.y) < 0.5 && Math.abs((mouse.in ? 1 : 0) - glow.a) < 0.01
      raf = dust.length || rings.length || !settled ? requestAnimationFrame(frame) : 0
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <canvas ref={ref} className="ns-cursor" aria-hidden="true" />
}

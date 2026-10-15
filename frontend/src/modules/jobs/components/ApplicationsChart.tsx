import { LineChart } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { EmptyState } from '@/ui/display'
import { useT } from '@/modules/jobs/i18n'
import type { Series } from '@/modules/jobs/types'

const H = 260
const PAD = { l: 34, r: 14, t: 12, b: 30 }

const day = (d: string) => new Date(`${d}T00:00:00`)
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => day(d).toLocaleDateString(intlLocale(), o)

/** Clean integer y-scale with about four steps. */
function niceScale(max: number) {
  if (max <= 4) return { top: 4, step: 1 }
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const f = raw / mag
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag
  return { top: step * Math.ceil(max / step), step }
}

/**
 * Applications per day, one 2px line per profile in the profile's color.
 * The legend toggles profiles; a crosshair snaps to the nearest day and the
 * tooltip lists every visible profile. A screen-reader table carries the data.
 */
export function ApplicationsChart({ dates, series, dim }: { dates: string[]; series: Series[]; dim?: boolean }) {
  const t = useT()
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [hover, setHover] = useState<number | null>(null)

  const n = dates.length
  const visible = useMemo(() => series.filter((s) => !hidden.has(s.profile_id)), [series, hidden])
  const total = series.reduce((a, s) => a + s.total, 0)
  const empty = !series.length || total === 0

  // the plot mounts only once there is data
  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(Math.round(entry.contentRect.width), 280)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [empty])

  if (empty) {
    return <EmptyState icon={LineChart} title={t('chart.empty')} className="py-12!">{t.rich('chart.emptyBody', { a: (c) => <Link to="/jobs/profiles">{c}</Link> })}</EmptyState>
  }

  const iw = width - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const base = PAD.t + ih
  const max = Math.max(0, ...visible.flatMap((s) => s.applied))
  const { top, step } = niceScale(max)
  const yTicks = Array.from({ length: top / step + 1 }, (_, i) => i * step)
  const dx = n > 1 ? iw / (n - 1) : 0
  const x = (i: number) => (n > 1 ? PAD.l + i * dx : PAD.l + iw / 2)
  const y = (v: number) => base - (v / top) * ih

  // x ticks: counted back from today so the last label is always "Today"
  const short = n <= 7
  const maxTicks = Math.max(2, Math.floor(iw / (short ? 58 : 66)))
  const every = Math.max(1, Math.ceil(n / maxTicks))
  const xTicks: number[] = []
  for (let i = n - 1; i >= 0; i -= every) xTicks.push(i)
  const tickLabel = (i: number) =>
    i === n - 1 ? t('chart.today') : fmt(dates[i], short ? { weekday: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' })

  const indexAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    return n > 1 ? Math.min(n - 1, Math.max(0, Math.round((px - PAD.l) / dx))) : 0
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const d = e.key === 'ArrowLeft' ? -1 : 1
      setHover((h) => Math.min(n - 1, Math.max(0, (h ?? n - 1) + (h === null ? 0 : d))))
    } else if (e.key === 'Escape') setHover(null)
  }

  const toggle = (id: string) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const tipRows = hover === null ? [] : [...visible].sort((a, b) => b.applied[hover] - a.applied[hover])
  const tipTotal = hover === null ? 0 : visible.reduce((a, s) => a + s.applied[hover], 0)
  const tipLeft = hover === null ? 0 : x(hover)
  const flip = tipLeft > width / 2

  return (
    <div className={cn('lchart-wrap', dim && 'is-dim')}>
      <div className="jlegend" role="group" aria-label={t('chart.legend')}>
        {series.map((s) => (
          <button
            key={s.profile_id}
            type="button"
            className="jchip"
            aria-pressed={!hidden.has(s.profile_id)}
            title={t('chart.toggle', { name: s.full_name })}
            style={{ '--c': personColor(s.color) } as CSSProperties}
            onClick={() => toggle(s.profile_id)}
          >
            <span className="key" aria-hidden="true" />
            <span className="nm">{s.full_name}</span>
            <b>{nf.format(s.total)}</b>
          </button>
        ))}
      </div>

      <div ref={host} className="lchart">
        <svg
          viewBox={`0 0 ${width} ${H}`}
          width={width}
          height={H}
          role="img"
          aria-label={t('chart.aria', { n })}
          tabIndex={0}
          onPointerMove={(e) => setHover(indexAt(e))}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} />
              <text className="axis" x={PAD.l - 8} y={y(v) + 4} textAnchor="end">{nf.format(v)}</text>
            </g>
          ))}
          {xTicks.map((i) => (
            <text key={i} className="axis" x={x(i)} y={H - 8} textAnchor={i === n - 1 && n > 1 ? 'end' : i === 0 ? 'start' : 'middle'}>
              {tickLabel(i)}
            </text>
          ))}

          {hover !== null && <line className="cross" x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={base} />}

          {visible.map((s) => {
            const d = smoothPath(s.applied.map((v, i) => [x(i), y(v)] as const))
            const style = { '--c': personColor(s.color) } as CSSProperties
            const at = hover ?? n - 1
            return (
              <g key={s.profile_id} style={style}>
                <path className="line" d={d} />
                <circle className="dot" cx={x(at)} cy={y(s.applied[at])} r={4} />
              </g>
            )
          })}
        </svg>

        {hover !== null && tipRows.length > 0 && (
          <div
            className="jtip"
            style={{ left: tipLeft, top: PAD.t, transform: flip ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
            role="status"
          >
            <div className="d">{fmt(dates[hover], { weekday: 'short', month: 'short', day: 'numeric' })}</div>
            {tipRows.map((s) => (
              <div key={s.profile_id} className="row" style={{ '--c': personColor(s.color) } as CSSProperties}>
                <span className="key" aria-hidden="true" />
                <b>{nf.format(s.applied[hover])}</b>
                <span className="nm">{s.full_name}</span>
              </div>
            ))}
            {tipRows.length > 1 && (
              <div className="row tot">
                <span />
                <b>{nf.format(tipTotal)}</b>
                <span className="nm">{t('chart.total')}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <table className="sr-only">
        <caption>{t('chart.caption')}</caption>
        <thead>
          <tr>
            <th>{t('chart.date')}</th>
            {series.map((s) => <th key={s.profile_id}>{s.full_name}</th>)}
          </tr>
        </thead>
        <tbody>
          {dates.map((d, i) => (
            <tr key={d}>
              <td>{d}</td>
              {series.map((s) => <td key={s.profile_id}>{s.applied[i]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * A smooth line through the points (monotone cubic, like d3.curveMonotoneX):
 * curves between days but never overshoots — no dips below zero, no fake peaks.
 */
function smoothPath(pts: readonly (readonly [number, number])[]): string {
  const n = pts.length
  if (n === 0) return ''
  const f = (v: number) => v.toFixed(1)
  if (n < 3) return pts.map(([px, py], i) => `${i ? 'L' : 'M'}${f(px)},${f(py)}`).join(' ')
  // secant slopes, then tangents that keep each segment monotone
  const dx: number[] = [], m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0]
    m[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0
  }
  const tan: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) tan[i] = 0
    else {
      const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1]
      tan[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i])
    }
  }
  tan[n - 1] = m[n - 2]
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3
    d += ` C${f(x0 + h)},${f(y0 + tan[i] * h)} ${f(x1 - h)},${f(y1 - tan[i + 1] * h)} ${f(x1)},${f(y1)}`
  }
  return d
}

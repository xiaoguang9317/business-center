import { useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/core/lib/cn'
import { intlLocale } from '@/core/i18n/locale'
import { useT } from '@/modules/licensing/i18n'

type Day = { day: string; count: number }

const H = 220
const PAD = { l: 28, r: 4, t: 10, b: 26 }

const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric' })

/** Single-series bar chart (licenses per day) with hover tooltip. */
export function IssuedChart({ data }: { data: Day[] }) {
  const host = useRef<HTMLDivElement>(null)
  const gid = `issued-${useId().replace(/:/g, '')}`
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState<number | null>(null)
  const t = useT()

  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(entry.contentRect.width, 280)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const iw = width - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const max = Math.max(0, ...data.map((d) => d.count))
  const step = max <= 4 ? 1 : Math.ceil(max / 4)
  const top = Math.max(step * 4, 4)
  const band = iw / Math.max(data.length, 1)
  const bw = Math.min(Math.max(band - Math.max(band * 0.32, 2), 4), 34)
  const y = (v: number) => PAD.t + ih - (v / top) * ih
  const base = PAD.t + ih
  const every = band < 34 ? 3 : band < 52 ? 2 : 1
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step)
  const h = hover !== null ? data[hover] : null

  return (
    <div ref={host} className={cn('chart', hover !== null && 'hovering')} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} role="img" aria-label={t('chart.aria')}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop className="bar-top" offset="0" />
            <stop className="bar-end" offset="1" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line className="gridline" x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="axis-label" x={PAD.l - 8} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.l + band * i + band / 2
          const x = cx - bw / 2
          const showLabel = i === data.length - 1 || (data.length - 1 - i) % every === 0
          let bar
          if (d.count > 0) {
            const yt = y(d.count)
            const r = Math.min(4, base - yt, bw / 2)
            bar = (
              <path
                className={cn('bar', hover === i && 'on')}
                fill={`url(#${gid})`}
                d={`M${x},${base} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${base} Z`}
              />
            )
          } else {
            bar = <rect className={cn('bar zero', hover === i && 'on')} x={x} y={base - 2} width={bw} height={2} rx={1} />
          }
          const today = i === data.length - 1
          const top = d.count > 0 ? y(d.count) : base - 2
          return (
            <g key={d.day}>
              {bar}
              {/* today's bar is live: a pulsing dot on top */}
              {today && (
                <g className="today-mark" aria-hidden="true">
                  <circle className="today-halo" cx={cx} cy={top - 7} r={3} />
                  <circle className="today-dot" cx={cx} cy={top - 7} r={3} />
                </g>
              )}
              {showLabel && (
                <text className={cn('axis-label', today && 'today')} x={cx} y={H - 6} textAnchor="middle">
                  {today ? t('chart.today') : dayLabel(d.day)}
                </text>
              )}
              <rect className="hit" x={PAD.l + band * i} y={PAD.t} width={band} height={ih} onMouseEnter={() => setHover(i)} />
            </g>
          )
        })}
      </svg>
      {h && hover !== null && (
        <div
          className="chart-tip absolute!"
          style={{ left: PAD.l + band * hover + band / 2, top: Math.min(y(h.count), base) - 4 }}
        >
          {t.rich('chart.tip', { b: (c) => <b>{c}</b> }, { day: dayLabel(h.day), count: h.count })}
        </div>
      )}
      <div className="sr-only">
        <table>
        <caption>{t('chart.caption')}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <td>{d.day}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  )
}

import { BarChart3 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/core/lib/palette'
import { EmptyState } from '@/ui/display'
import { useT } from '@/modules/time/i18n'
import { fmtDay, fmtDuration, parseDay, type Daily } from '@/modules/time/lib/time'
import type { Category } from '@/modules/time/types'

const H = 260
const PAD = { l: 38, r: 12, t: 12, b: 30 }

/** A clean hour scale with about four steps. */
function hourScale(maxHours: number) {
  const steps = [0.5, 1, 2, 3, 4, 6, 8, 12]
  const step = steps.find((s) => maxHours / s <= 4) ?? 12
  return { top: Math.max(step, step * Math.ceil(maxHours / step)), step }
}

/**
 * Hours per day, one stacked bar per day with a segment per category (in its
 * color). Hover or arrow keys show that day's breakdown. A screen-reader
 * table carries the numbers.
 */
export function DayChart({ data, categories }: { data: Daily; categories: Category[] }) {
  const t = useT()
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  const n = data.days.length
  const hasData = data.total > 0

  // the plot mounts only once there is data
  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(Math.round(e.contentRect.width), 280)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasData])

  if (data.total === 0) {
    return <EmptyState icon={BarChart3} title={t('chart.empty')} className="py-12!">{t('chart.emptyBody')}</EmptyState>
  }

  // stack order = category order; only categories with time in the range
  const cats = categories.filter((c) => data.totals[c.id])
  const dayTotals = data.perDay.map((d) => Object.values(d).reduce((a, v) => a + v, 0))
  const { top, step } = hourScale(Math.max(...dayTotals) / 3600)
  const iw = width - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const base = PAD.t + ih
  const slot = iw / n
  const bw = Math.max(3, Math.min(34, slot * 0.62))
  const x = (i: number) => PAD.l + slot * i + slot / 2
  const y = (sec: number) => base - (sec / 3600 / top) * ih
  const yTicks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)

  const short = n <= 7
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / (short ? 58 : 64)))))
  const xTicks: number[] = []
  for (let i = n - 1; i >= 0; i -= every) xTicks.push(i)

  const indexAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    return Math.min(n - 1, Math.max(0, Math.floor((px - PAD.l) / slot)))
  }
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      setHover((h) => Math.min(n - 1, Math.max(0, h === null ? n - 1 : h + (e.key === 'ArrowLeft' ? -1 : 1))))
    } else if (e.key === 'Escape') setHover(null)
  }

  const tip = hover === null ? [] : cats.filter((c) => data.perDay[hover][c.id]).sort((a, b) => data.perDay[hover][b.id] - data.perDay[hover][a.id])
  const flip = hover !== null && x(hover) > width / 2

  return (
    <div className="tm-chart">
      <div className="tm-legend">
        {cats.map((c) => (
          <span key={c.id} className="tm-legend-item" style={{ '--c': personColor(c.color) } as CSSProperties}>
            <i aria-hidden="true" />
            {c.name}
          </span>
        ))}
      </div>
      <div ref={host} className="tm-plot">
        <svg
          viewBox={`0 0 ${width} ${H}`}
          width={width}
          height={H}
          role="img"
          aria-label={t('chart.aria')}
          tabIndex={0}
          className={cn(hover !== null && 'hovering')}
          onPointerMove={(e) => setHover(indexAt(e))}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.l} x2={width - PAD.r} y1={y(v * 3600)} y2={y(v * 3600)} />
              <text className="axis" x={PAD.l - 8} y={y(v * 3600) + 4} textAnchor="end">{t('chart.hours', { h: v })}</text>
            </g>
          ))}
          {xTicks.map((i) => (
            <text key={i} className="axis" x={x(i)} y={H - 8} textAnchor="middle">
              {i === n - 1 ? t('chart.today') : fmtDay(parseDay(data.days[i]), short ? { weekday: 'short' } : { month: 'numeric', day: 'numeric' })}
            </text>
          ))}
          {data.perDay.map((d, i) => {
            let acc = 0
            return (
              <g key={i} className={cn('bar', hover === i && 'on')}>
                {cats.map((c) => {
                  const v = d[c.id]
                  if (!v) return null
                  const y0 = y(acc)
                  acc += v
                  const h = Math.max(1, y0 - y(acc))
                  return <rect key={c.id} x={x(i) - bw / 2} y={y0 - h} width={bw} height={h} rx={Math.min(3, bw / 4)} style={{ fill: personColor(c.color) }} />
                })}
              </g>
            )
          })}
        </svg>
        {hover !== null && (
          <div className="tm-tip" style={{ left: x(hover), top: PAD.t, transform: flip ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)' }} role="status">
            <div className="d">{fmtDay(parseDay(data.days[hover]), { weekday: 'long', month: 'short', day: 'numeric' })}</div>
            {tip.length ? (
              tip.map((c) => (
                <div key={c.id} className="row" style={{ '--c': personColor(c.color) } as CSSProperties}>
                  <i aria-hidden="true" />
                  <span className="nm">{c.name}</span>
                  <b>{fmtDuration(data.perDay[hover][c.id])}</b>
                </div>
              ))
            ) : (
              <div className="row none">{t('chart.nothing')}</div>
            )}
            {tip.length > 1 && (
              <div className="row tot">
                <span />
                <span className="nm">{t('chart.total')}</span>
                <b>{fmtDuration(dayTotals[hover])}</b>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="sr-only">
        <table>
          <caption>{t('chart.aria')}</caption>
          <thead>
            <tr>
              <th>{t('chart.date')}</th>
              {cats.map((c) => <th key={c.id}>{c.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.days.map((d, i) => (
              <tr key={d}>
                <td>{d}</td>
                {cats.map((c) => <td key={c.id}>{fmtDuration(data.perDay[i][c.id] ?? 0)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

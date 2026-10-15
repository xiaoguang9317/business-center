import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Clock } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { isoDateFromToday, nf, toISODate } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { Button } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { hourlyQuery, viewerTimeZone } from '@/modules/jobs/api'
import { REGIONS, isRegion, regionLabel } from '@/modules/jobs/lib/regions'
import { useT } from '@/modules/jobs/i18n'
import type { HourlyStats, HourZone } from '@/modules/jobs/types'

const PRESETS = ['7', '30', '90'] as const
type Preset = (typeof PRESETS)[number]
type RangeChoice = Preset | 'custom'
type Measure = 'sum' | 'avg'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const MAX_SPAN = 365 // from … to inclusive = 366 days at most

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}
const fmtDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric', year: 'numeric' })
const hh = (h: number) => String(h).padStart(2, '0')
/** "09:00–09:59" */
const hourRange = (h: number) => `${hh(h)}:00–${hh(h)}:59`

const decCache = new Map<string, Intl.NumberFormat>()
/** Up to two decimals, in the current language. */
const dec = (v: number) => {
  const tag = intlLocale()
  let f = decCache.get(tag)
  if (!f) decCache.set(tag, (f = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 })))
  return f.format(v)
}

/**
 * "Applications by hour" card: its own date range (presets or custom, kept in
 * ?hfrom=&hto=), Sum / Average and My time / Applied time toggles, summary
 * numbers and a 24-bar chart (stacked by profile when several are shown).
 * It has its own region filter (?hregion=); every profile in that region counts.
 */
export function HourlyCard() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const [measure, setMeasure] = useState<Measure>('sum')
  const [zone, setZone] = useState<HourZone>('viewer')
  const [customOpen, setCustomOpen] = useState(false)

  const today = isoDateFromToday(0)
  const presetFrom = (p: Preset) => isoDateFromToday(-(Number(p) - 1))
  const qRegion = params.get('hregion') ?? ''
  const region = isRegion(qRegion) ? qRegion : ''
  const setRegion = (v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set('hregion', v)
      else n.delete('hregion')
      return n
    }, { replace: true })
  const qTo = params.get('hto') ?? ''
  const qFrom = params.get('hfrom') ?? ''
  const to = ISO.test(qTo) ? qTo : today
  const from = ISO.test(qFrom) ? qFrom : presetFrom('7')
  const preset = PRESETS.find((p) => to === today && from === presetFrom(p))
  const choice: RangeChoice = customOpen || !preset ? 'custom' : preset

  const setRange = (f: string, tt: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (tt === today && f === presetFrom('7')) {
        n.delete('hfrom')
        n.delete('hto')
      } else {
        n.set('hfrom', f)
        n.set('hto', tt)
      }
      return n
    }, { replace: true })

  const pickRange = (v: RangeChoice) => {
    if (v === 'custom') return setCustomOpen(true)
    setCustomOpen(false)
    setRange(presetFrom(v), today)
  }

  const tz = viewerTimeZone()
  const q = useQuery(hourlyQuery({ from, to, zone, region, profile: '' }))
  const d = q.data

  const subtitle =
    zone === 'viewer'
      ? t('hourly.subtitleViewer', { tz, from: fmtDay(from), to: fmtDay(to) })
      : t('hourly.subtitleApplied', { from: fmtDay(from), to: fmtDay(to) })

  return (
    <Card className="mb-4">
      <CardHeader title={t('hourly.title')} subtitle={subtitle} />
      <div className="jhour-controls">
        <Segmented
          label={t('hourly.range')}
          value={choice}
          onChange={pickRange}
          options={[...PRESETS.map((p) => ({ value: p as RangeChoice, label: t('dash.days', { n: p }) })), { value: 'custom', label: t('hourly.custom') }]}
        />
        {choice === 'custom' && (
          <div className="jhour-dates">
            <label>
              <span>{t('hourly.from')}</span>
              <input
                type="date"
                className="input"
                value={from}
                min={addDays(to, -MAX_SPAN)}
                max={to}
                onChange={(e) => {
                  const v = e.target.value
                  if (ISO.test(v) && v <= to && v >= addDays(to, -MAX_SPAN)) setRange(v, to)
                }}
              />
            </label>
            <span className="sep" aria-hidden="true">–</span>
            <label>
              <span>{t('hourly.to')}</span>
              <input
                type="date"
                className="input"
                value={to}
                min={from}
                max={today}
                onChange={(e) => {
                  const v = e.target.value
                  if (!ISO.test(v) || v < from || v > today) return
                  // keep the span within a year by pulling the start along
                  setRange(v > addDays(from, MAX_SPAN) ? addDays(v, -MAX_SPAN) : from, v)
                }}
              />
            </label>
          </div>
        )}
        <div className="jhour-toggles">
          <select className="select jhour-region" aria-label={t('filter.region')} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">{t('filter.allRegions')}</option>
            {REGIONS.map((r) => <option key={r} value={r}>{regionLabel(r)}</option>)}
          </select>
          <Segmented label={t('hourly.measure')} value={measure} onChange={setMeasure} options={[{ value: 'sum', label: t('hourly.sum') }, { value: 'avg', label: t('hourly.avg') }]} />
          <Segmented
              label={t('hourly.zone')}
              value={zone}
              onChange={setZone}
              options={[
                { value: 'viewer', label: <span title={t('hourly.zoneViewerTitle', { tz })}>{t('hourly.zoneViewer')}</span> },
                { value: 'applied', label: <span title={t('hourly.zoneAppliedTitle')}>{t('hourly.zoneApplied')}</span> },
              ]}
            />
        </div>
      </div>

      {q.error && !d ? (
        <EmptyState icon={AlertTriangle} title={t('hourly.loadFailed')} className="py-10!" action={<Button onClick={() => q.refetch()}>{t('common.retry')}</Button>}>
          {q.error.message}
        </EmptyState>
      ) : !d ? (
        <div className="px-5 pb-5"><Skeleton className="mb-4 h-10! w-2/3" /><Skeleton className="h-[240px]!" /></div>
      ) : (
        <>
          <Summary d={d} />
          <div className="pt-2 pb-3">
            <HourBars d={d} measure={measure} dim={q.isPlaceholderData} zoneLabel={zone === 'viewer' ? tz : t('hourly.zoneAppliedShort')} />
          </div>
        </>
      )}
    </Card>
  )
}

function Summary({ d }: { d: HourlyStats }) {
  const t = useT()
  let busy = -1
  d.sum.forEach((v, h) => {
    if (v > 0 && (busy < 0 || v > d.sum[busy])) busy = h
  })
  return (
    <div className="jhour-sum">
      <div><span>{t('hourly.total')}</span><b>{nf.format(d.total)}</b></div>
      <div><span>{t('hourly.days')}</span><b>{nf.format(d.days)}</b></div>
      <div><span>{t('hourly.perDay')}</span><b>{dec(d.avg_per_day)}</b></div>
      <div>
        <span>{t('hourly.busiest')}</span>
        <b>{busy < 0 ? '—' : hourRange(busy)}</b>
        {busy >= 0 && <small>{t('hourly.busiestHint', { count: d.sum[busy], n: nf.format(d.sum[busy]) })}</small>}
      </div>
    </div>
  )
}

const H = 250
const PAD = { l: 40, r: 12, t: 22, b: 28 }
const GAP = 2 // surface gap between stacked segments
const RADIUS = 4

/** Clean y-scale with about four steps; integers for sums, decimals allowed for averages. */
function niceScale(max: number, integer: boolean) {
  if (max <= 0) return integer ? { top: 4, step: 1 } : { top: 1, step: 0.25 }
  if (integer && max <= 4) return { top: 4, step: 1 }
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const f = raw / mag
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag
  if (integer) step = Math.max(1, Math.round(step))
  const top = Math.ceil(max / step - 1e-9) * step
  return { top: Number(top.toPrecision(6)), step }
}

/** A bar with a 4px rounded data end and a square foot. */
function roundTop(x: number, y: number, w: number, h: number) {
  const r = Math.min(RADIUS, h, w / 2)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

type Layer = { id: string; name: string; color: string; sum: number[]; avg: number[] }

function HourBars({ d, measure, dim, zoneLabel }: { d: HourlyStats; measure: Measure; dim?: boolean; zoneLabel: string }) {
  const t = useT()
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  const [hover, setHover] = useState<number | null>(null)
  const empty = d.total === 0

  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(Math.round(entry.contentRect.width), 280)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [empty])

  if (empty) return <EmptyState icon={Clock} title={t('hourly.empty')} className="py-12!">{t('hourly.emptyBody')}</EmptyState>

  // stacked by profile (legend order) when several profiles contribute; otherwise one color
  const active = d.profiles.filter((p) => p.total > 0)
  const stacked = active.length > 1
  const layers: Layer[] = stacked
    ? active.map((p) => ({ id: p.profile_id, name: p.full_name, color: personColor(p.color), sum: p.sum, avg: p.avg }))
    : [{ id: 'all', name: active[0]?.full_name ?? t('chart.total'), color: personColor(active[0]?.color), sum: d.sum, avg: d.avg }]
  const val = (l: Layer, h: number) => (measure === 'sum' ? l.sum[h] : l.avg[h]) ?? 0
  const totalAt = (h: number) => (measure === 'sum' ? d.sum[h] : d.avg[h]) ?? 0

  const iw = width - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const base = PAD.t + ih
  const max = Math.max(0, ...Array.from({ length: 24 }, (_, h) => totalAt(h)))
  const { top, step } = niceScale(max, measure === 'sum')
  const yTicks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Number((i * step).toPrecision(6)))
  const band = iw / 24
  const bw = Math.max(4, Math.min(24, band - 4))
  const bx = (h: number) => PAD.l + h * band + (band - bw) / 2
  const y = (v: number) => base - (v / top) * ih
  const labelEvery = band >= 26 ? 1 : band >= 15 ? 2 : 3
  const fmtV = (v: number) => (measure === 'sum' ? nf.format(v) : dec(v))

  let peak = 0
  for (let h = 1; h < 24; h++) if (totalAt(h) > totalAt(peak)) peak = h

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const k = e.key
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault()
      const dir = k === 'ArrowLeft' ? -1 : 1
      setHover((h) => (h === null ? (dir > 0 ? 0 : 23) : Math.min(23, Math.max(0, h + dir))))
    } else if (k === 'Home' || k === 'End') {
      e.preventDefault()
      setHover(k === 'Home' ? 0 : 23)
    } else if (k === 'Escape') setHover(null)
  }

  const tipLeft = hover === null ? 0 : bx(hover) + bw / 2
  const flip = tipLeft > width / 2
  const tipRows = hover === null || !stacked ? [] : [...layers].filter((l) => l.sum[hover] > 0).sort((a, b) => b.sum[hover] - a.sum[hover])

  return (
    <div className={cn('lchart-wrap', dim && 'is-dim')}>
      {stacked && (
        <ul className="jlegend jhour-legend" aria-label={t('hourly.legend')}>
          {layers.map((l) => (
            <li key={l.id} className="jchip static" style={{ '--c': l.color } as CSSProperties}>
              <span className="key" aria-hidden="true" />
              <span className="nm">{l.name}</span>
              <b>{nf.format(l.sum.reduce((a, v) => a + v, 0))}</b>
            </li>
          ))}
        </ul>
      )}

      <div ref={host} className="lchart hchart">
        <svg
          viewBox={`0 0 ${width} ${H}`}
          width={width}
          height={H}
          role="img"
          aria-label={t('hourly.aria', { from: fmtDay(d.from), to: fmtDay(d.to) })}
          tabIndex={0}
          className={cn(hover !== null && 'hovering')}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line className="grid" x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} />
              <text className="axis" x={PAD.l - 8} y={y(v) + 4} textAnchor="end">{fmtV(v)}</text>
            </g>
          ))}

          {Array.from({ length: 24 }, (_, h) => {
            const x = bx(h)
            let acc = 0
            const segs = layers
              .map((l) => ({ l, v: val(l, h) }))
              .filter((s) => s.v > 0)
            return (
              <g key={h} className={cn('col', hover === h && 'on')} onPointerEnter={() => setHover(h)}>
                <rect className="hit" x={PAD.l + h * band} y={PAD.t} width={band} height={ih} />
                {segs.map((s, i) => {
                  const y0 = y(acc)
                  acc += s.v
                  const y1 = y(acc)
                  const last = i === segs.length - 1
                  const hgt = Math.max(last ? y0 - y1 : y0 - y1 - GAP, 0)
                  if (hgt <= 0.3) return null
                  const style = { '--c': s.l.color } as CSSProperties
                  return last
                    ? <path key={s.l.id} className="seg" style={style} d={roundTop(x, y0 - hgt, bw, hgt)} />
                    : <rect key={s.l.id} className="seg" style={style} x={x} y={y0 - hgt} width={bw} height={hgt} />
                })}
                {(h % labelEvery === 0) && (
                  <text className={cn('axis', hover === h && 'on')} x={x + bw / 2} y={H - 8} textAnchor="middle">{hh(h)}</text>
                )}
              </g>
            )
          })}

          {totalAt(peak) > 0 && hover === null && (
            <text className="peak" x={bx(peak) + bw / 2} y={y(totalAt(peak)) - 6} textAnchor="middle">{fmtV(totalAt(peak))}</text>
          )}
        </svg>

        {hover !== null && (
          <div className="jtip" style={{ left: tipLeft, top: PAD.t, transform: flip ? 'translateX(calc(-100% - 16px))' : 'translateX(16px)' }} role="status">
            <div className="d">{hourRange(hover)} · {zoneLabel}</div>
            <div className="row">
              <span />
              <b>{nf.format(d.sum[hover] ?? 0)}</b>
              <span className="nm">{t('hourly.sum')}</span>
            </div>
            <div className="row">
              <span />
              <b>{dec(d.avg[hover] ?? 0)}</b>
              <span className="nm">{t('hourly.perDay')}</span>
            </div>
            {tipRows.length > 0 && (
              <div className="brk">
                {tipRows.map((l) => (
                  <div key={l.id} className="row" style={{ '--c': l.color } as CSSProperties}>
                    <span className="key" aria-hidden="true" />
                    <b>{nf.format(l.sum[hover])}</b>
                    <span className="nm">{l.name}</span>
                    <span className="avg">{t('hourly.avgPerDay', { n: dec(l.avg[hover]) })}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <table className="sr-only">
        <caption>{t('hourly.caption')} ({zoneLabel})</caption>
        <thead>
          <tr>
            <th>{t('hourly.hour')}</th>
            <th>{t('hourly.sum')}</th>
            <th>{t('hourly.perDay')}</th>
            {stacked && layers.map((l) => <th key={l.id}>{l.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 24 }, (_, h) => (
            <tr key={h}>
              <td>{hourRange(h)}</td>
              <td>{d.sum[h] ?? 0}</td>
              <td>{dec(d.avg[h] ?? 0)}</td>
              {stacked && layers.map((l) => <td key={l.id}>{l.sum[h]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

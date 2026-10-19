import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Clock, Globe } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useSearchParams } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { isoDateFromToday, nf, toISODate } from '@/core/lib/format'
import { Button } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { hourlyQuery, viewerTimeZone } from '@/modules/jobs/api'
import { areaPath, smoothPath } from '@/core/lib/chart'
import { REGIONS, isRegion, regionLabel } from '@/modules/jobs/lib/regions'
import { useT } from '@/modules/jobs/i18n'
import type { HourlyLineKey, HourlyStats, Region } from '@/modules/jobs/types'

type Measure = 'sum' | 'avg'

/** Drawing (and legend) order: rejected on top, so it stays visible where lines meet at zero. */
const HOURLY_LINES: readonly HourlyLineKey[] = ['applied', 'interviewed', 'rejected']
type T = ReturnType<typeof useT>

const ISO = /^\d{4}-\d{2}-\d{2}$/
const DEFAULT_DAYS = 30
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

const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 1 }).format(v)
const decCache = new Map<string, Intl.NumberFormat>()
/** Up to two decimals, in the current language. */
const dec = (v: number) => {
  const tag = intlLocale()
  let f = decCache.get(tag)
  if (!f) decCache.set(tag, (f = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 })))
  return f.format(v)
}

const lineColor = (k: HourlyLineKey) => ({ '--c': `var(--hr-${k})` }) as CSSProperties

/** The zone's name for a region (or the viewer's), known before the response arrives. */
const zoneName = (t: T, region: Region | '') => (region ? t(`hourly.tz.${region}`) : t('hourly.tz.viewer'))

/**
 * How the hours' zone reads, from the response: a short label (tooltip, subtitle)
 * and the badge, e.g. "US Eastern · EDT (UTC−04:00)" or, for all regions,
 * "Your time zone · America/Chicago (UTC−05:00)".
 */
function zoneInfo(t: T, d: HourlyStats) {
  const name = zoneName(t, d.region)
  const offset = d.utc_offset.replace(/^-/, '−')
  if (!d.region) return { short: d.tz, badge: t('hourly.badge', { name, abbr: d.tz, offset }) }
  // Go prints a numeric abbreviation ("-03") where tzdata has no letters (São Paulo)
  const abbr = /^[A-Za-z]+$/.test(d.tz_abbr) ? d.tz_abbr : d.region === 'LATAM' ? 'BRT' : `UTC${offset}`
  return { short: t('hourly.zoneShort', { name, abbr }), badge: t('hourly.badge', { name, abbr, offset }) }
}

/**
 * "Applications by hour" card: its own date range (?hfrom=&hto=, default the
 * last 30 days) and region (?hregion=, which also picks the time zone on the
 * server), a Sum / Average toggle, summary numbers and three smooth lines —
 * applied, interviewed and rejected — over the 24 hours of the day.
 */
export function HourlyCard() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const [measure, setMeasure] = useState<Measure>('sum')

  const today = isoDateFromToday(0)
  const defFrom = addDays(today, -(DEFAULT_DAYS - 1))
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
  const valid = ISO.test(qFrom) && ISO.test(qTo) && qFrom <= qTo && qTo <= today && qFrom >= addDays(qTo, -MAX_SPAN)
  const from = valid ? qFrom : defFrom
  const to = valid ? qTo : today

  const setRange = (f: string, tt: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (tt === today && f === defFrom) {
        n.delete('hfrom')
        n.delete('hto')
      } else {
        n.set('hfrom', f)
        n.set('hto', tt)
      }
      return n
    }, { replace: true })

  const q = useQuery(hourlyQuery({ from, to, region }))
  const d = q.data
  // while another region loads, the previous response still shows (dimmed): name the zone from the selection
  const fresh = d && !q.isPlaceholderData ? zoneInfo(t, d) : null
  const name = zoneName(t, region)
  const short = fresh?.short ?? (region ? name : viewerTimeZone())
  const range = { from: fmtDay(from), to: fmtDay(to) }
  const subtitle = region ? t('hourly.subtitle', { zone: short, ...range }) : t('hourly.subtitleViewer', { zone: short, ...range })

  return (
    <Card className="mb-4">
      <CardHeader title={t('hourly.title')} subtitle={subtitle} />
      <div className="jhour-controls">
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
        <div className="jhour-toggles">
          <select className="select jhour-region" aria-label={t('filter.region')} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">{t('filter.allRegions')}</option>
            {REGIONS.map((r) => <option key={r} value={r}>{regionLabel(r)}</option>)}
          </select>
          <span className="jhour-tz" title={t('hourly.tzLabel')}>
            <Globe size={14} aria-hidden="true" />
            <span className="sr-only">{t('hourly.tzLabel')}: </span>
            <span className="nm">{fresh?.badge ?? (region ? name : `${name} · ${viewerTimeZone()}`)}</span>
          </span>
          <Segmented label={t('hourly.measure')} value={measure} onChange={setMeasure} options={[{ value: 'sum', label: t('hourly.sum') }, { value: 'avg', label: t('hourly.avg') }]} />
        </div>
      </div>

      {q.error && !d ? (
        <EmptyState icon={AlertTriangle} title={t('hourly.loadFailed')} className="py-10!" action={<Button onClick={() => q.refetch()}>{t('common.retry')}</Button>}>
          {q.error.message}
        </EmptyState>
      ) : !d ? (
        <div className="px-5 pb-5"><Skeleton className="mb-4 h-10! w-2/3" /><Skeleton className="h-[260px]!" /></div>
      ) : (
        <>
          <Summary d={d} />
          <div className="pt-2">
            <HourLines d={d} measure={measure} dim={q.isPlaceholderData} zoneLabel={short} />
          </div>
          <p className="jhour-note">{t('hourly.note')}</p>
        </>
      )}
    </Card>
  )
}

function Summary({ d }: { d: HourlyStats }) {
  const t = useT()
  const applied = d.lines.applied
  let busy = -1
  applied.sum.forEach((v, h) => {
    if (v > 0 && (busy < 0 || v > applied.sum[busy])) busy = h
  })
  return (
    <div className="jhour-sum">
      <div><span>{t('hourly.total')}</span><b>{nf.format(applied.total)}</b></div>
      <div><span>{t('hourly.line.interviewed')}</span><b>{nf.format(d.lines.interviewed.total)}</b></div>
      <div><span>{t('hourly.line.rejected')}</span><b>{nf.format(d.lines.rejected.total)}</b></div>
      <div><span>{t('hourly.days')}</span><b>{nf.format(d.days)}</b></div>
      <div><span>{t('hourly.perDay')}</span><b>{dec(d.avg_per_day)}</b></div>
      <div>
        <span>{t('hourly.busiest')}</span>
        <b>{busy < 0 ? '—' : hourRange(busy)}</b>
        {busy >= 0 && <small>{t('hourly.busiestHint', { count: applied.sum[busy], n: nf.format(applied.sum[busy]) })}</small>}
      </div>
    </div>
  )
}

const H = 260
const PAD = { l: 40, r: 16, t: 18, b: 28 }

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
  return { top: Number(top.toPrecision(6)), step: Number(step.toPrecision(6)) }
}

const HOURS = Array.from({ length: 24 }, (_, h) => h)

/**
 * Three 2px monotone lines over the hours 00–23. The legend toggles lines; a
 * crosshair (pointer or arrow keys) snaps to an hour and the tooltip gives each
 * visible line's sum and per-day average. A screen-reader table carries the data.
 */
function HourLines({ d, measure, dim, zoneLabel }: { d: HourlyStats; measure: Measure; dim?: boolean; zoneLabel: string }) {
  const t = useT()
  const host = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/:/g, '')
  const [width, setWidth] = useState(720)
  const [hover, setHover] = useState<number | null>(null)
  // the last hovered hour: dots and crosshair fade out there (and glide on from there), not from midnight
  const [at, setAt] = useState(0)
  if (hover !== null && hover !== at) setAt(hover)
  const [hidden, setHidden] = useState<Set<HourlyLineKey>>(() => new Set())
  const empty = d.lines.applied.total === 0

  // the plot mounts only once there is data
  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(Math.round(entry.contentRect.width), 280)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [empty])

  if (empty) return <EmptyState icon={Clock} title={t('hourly.empty')} className="py-12!">{t('hourly.emptyBody')}</EmptyState>

  const visible = HOURLY_LINES.filter((k) => !hidden.has(k))
  const val = (k: HourlyLineKey, h: number) => d.lines[k][measure][h] ?? 0
  const label = (k: HourlyLineKey) => t(`hourly.line.${k}`)

  const iw = width - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const base = PAD.t + ih
  const max = Math.max(0, ...visible.flatMap((k) => HOURS.map((h) => val(k, h))))
  const { top, step } = niceScale(max, measure === 'sum')
  const yTicks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Number((i * step).toPrecision(6)))
  const dx = iw / 23
  const x = (h: number) => PAD.l + h * dx
  const y = (v: number) => base - (v / top) * ih
  const labelEvery = dx >= 28 ? 1 : dx >= 15 ? 2 : 3
  const fmtV = (v: number) => (measure === 'sum' ? nf.format(v) : dec(v))

  const hourAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    return Math.min(23, Math.max(0, Math.round((px - PAD.l) / dx)))
  }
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
  const toggle = (k: HourlyLineKey) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })

  // one selective direct label: the peak of the first visible line, when nothing is hovered
  const lead = visible[0]
  let peak = 0
  if (lead) for (let h = 1; h < 24; h++) if (val(lead, h) > val(lead, peak)) peak = h

  const tipLeft = hover === null ? 0 : x(hover)
  const flip = tipLeft > width / 2

  return (
    <div className={cn('lchart-wrap', dim && 'is-dim')}>
      <div className="jlegend" role="group" aria-label={t('hourly.legend')}>
        {HOURLY_LINES.map((k) => (
          <button
            key={k}
            type="button"
            className="jchip"
            aria-pressed={!hidden.has(k)}
            title={t('hourly.toggle', { name: label(k) })}
            style={lineColor(k)}
            onClick={() => toggle(k)}
          >
            <span className="key" aria-hidden="true" />
            <span className="nm">{label(k)}</span>
            <b>{nf.format(d.lines[k].total)}</b>
          </button>
        ))}
      </div>

      <div ref={host} className="lchart hchart">
        <svg
          viewBox={`0 0 ${width} ${H}`}
          width={width}
          height={H}
          role="img"
          aria-label={t('hourly.aria', { zone: zoneLabel, from: fmtDay(d.from), to: fmtDay(d.to) })}
          tabIndex={0}
          onPointerMove={(e) => setHover(hourAt(e))}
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
          {HOURS.filter((h) => h % labelEvery === 0 || h === hover).map((h) => (
            <text key={h} className={cn('axis', hover === h && 'on')} x={x(h)} y={H - 8} textAnchor={h === 0 ? 'start' : 'middle'}>
              {hh(h)}
            </text>
          ))}

          {/* the crosshair glides between hours (transform transition) */}
          <line className={cn('cross', hover !== null && 'on')} x1={0} x2={0} y1={PAD.t} y2={base} style={{ transform: `translateX(${x(at)}px)` }} />

          {/* soft washes first, under every line */}
          {visible.map((k) => (
            <g key={k} style={lineColor(k)}>
              <defs>
                <linearGradient id={`${uid}-${k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop className="wash-top" offset="0" />
                  <stop className="wash-end" offset="1" />
                </linearGradient>
              </defs>
              <path className="area" fill={`url(#${uid}-${k})`} d={areaPath(smoothPath(HOURS.map((h) => [x(h), y(val(k, h))] as const)), x(0), x(23), base)} />
            </g>
          ))}
          {visible.map((k) => (
            <path key={k} className="line" style={lineColor(k)} d={smoothPath(HOURS.map((h) => [x(h), y(val(k, h))] as const))} />
          ))}
          {/* dots glide with the crosshair; they're kept mounted so they can move */}
          {visible.map((k) => (
            <circle key={k} className={cn('dot', hover === null && 'off')} style={lineColor(k)} cx={x(at)} cy={y(val(k, at))} r={4} />
          ))}

          {lead && hover === null && val(lead, peak) > 0 && (
            <text className="peak" x={x(peak)} y={y(val(lead, peak)) - 8} textAnchor={peak === 0 ? 'start' : peak === 23 ? 'end' : 'middle'}>
              {fmtV(val(lead, peak))}
            </text>
          )}
        </svg>

        {hover !== null && visible.length > 0 && (
          <div className="jtip" style={{ left: tipLeft, top: PAD.t, transform: flip ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)' }} role="status">
            <div className="d">{hourRange(hover)} · {zoneLabel}</div>
            {visible.map((k) => (
              <div key={k} className="row wide" style={lineColor(k)}>
                <span className="key" aria-hidden="true" />
                <b>{nf.format(d.lines[k].sum[hover] ?? 0)}</b>
                <span className="nm">{label(k)}</span>
                <span className="avg">{t('hourly.avgPerDay', { n: dec(d.lines[k].avg[hover] ?? 0) })}</span>
              </div>
            ))}
            {(['interviewed', 'rejected'] as const).map((k, i) => {
              const applied = d.lines.applied.sum[hover] ?? 0
              const n = d.lines[k].sum[hover] ?? 0
              return (
                <div key={k} className={cn('row rate', i === 0 && 'tot')} style={lineColor(k)}>
                  <span className="key" aria-hidden="true" />
                  <b>{applied ? pct(n / applied) : '—'}</b>
                  <span className="nm">{t(`hourly.rate.${k}`)}</span>
                  {applied > 0 && <span className="avg">{t('hourly.rateOf', { n: nf.format(n), total: nf.format(applied) })}</span>}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="sr-only">
        <table>
        <caption>{t('hourly.caption')} ({zoneLabel})</caption>
        <thead>
          <tr>
            <th>{t('hourly.hour')}</th>
            {HOURLY_LINES.map((k) => <th key={`${k}s`}>{t('hourly.sumCol', { name: label(k) })}</th>)}
            {HOURLY_LINES.map((k) => <th key={`${k}a`}>{t('hourly.avgCol', { name: label(k) })}</th>)}
          </tr>
        </thead>
        <tbody>
          {HOURS.map((h) => (
            <tr key={h}>
              <td>{hourRange(h)}</td>
              {HOURLY_LINES.map((k) => <td key={`${k}s`}>{d.lines[k].sum[h] ?? 0}</td>)}
              {HOURLY_LINES.map((k) => <td key={`${k}a`}>{dec(d.lines[k].avg[h] ?? 0)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  )
}

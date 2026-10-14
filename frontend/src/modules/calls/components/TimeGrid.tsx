import { Phone } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/modules/calls/lib/people'
import {
  addDaysC,
  allDaySpan,
  civilOf,
  cmpC,
  fmtC,
  hourLabelIn,
  keyC,
  sameC,
  timeIn,
  tzAbbr,
  tzCity,
  zoned,
  zparts,
  type Civil,
} from '@/modules/calls/lib/tz'
import type { TzSettings } from '@/modules/calls/lib/tzSettings'
import type { ScheduleEvent } from '@/modules/calls/types'
import { useT } from '@/modules/calls/i18n'

const HOURS = Array.from({ length: 24 }, (_, i) => i)

type Placed = { ev: ScheduleEvent; top: number; height: number; col: number; cols: number }

/**
 * Lays out one day's timed events (in the primary zone). Overlapping events
 * share the width in columns; "free" blocks sit full-width behind the rest.
 */
function layoutDay(day: Civil, tz: string, events: ScheduleEvent[], hourPx: number): Placed[] {
  const dayStart = zoned(day, 0, 0, tz).getTime()
  const dayEnd = zoned(addDaysC(day, 1), 0, 0, tz).getTime()
  const span = (ev: ScheduleEvent) => ({ ev, s: Math.max(new Date(ev.start).getTime(), dayStart), e: Math.min(new Date(ev.end).getTime(), dayEnd) })
  const pos = (s: number, e: number) => ({ top: ((s - dayStart) / 3_600_000) * hourPx, height: Math.max(((e - s) / 3_600_000) * hourPx, 20) })
  const isFree = (ev: ScheduleEvent) => ev.kind === 'calendar' && !ev.busy

  const background: Placed[] = events
    .filter(isFree)
    .map(span)
    .filter((x) => x.e > x.s)
    .map(({ ev, s, e }) => ({ ev, ...pos(s, e), col: 0, cols: 1 }))

  const items = events.filter((ev) => !isFree(ev)).map(span).filter((x) => x.e > x.s).sort((a, b) => a.s - b.s || b.e - a.e)
  const out: Placed[] = []
  let cluster: { item: (typeof items)[number]; col: number }[] = []
  let clusterEnd = -Infinity
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((c) => c.col + 1))
    for (const { item, col } of cluster) out.push({ ev: item.ev, ...pos(item.s, item.e), col, cols })
    cluster = []
  }
  for (const item of items) {
    if (item.s >= clusterEnd) {
      flush()
      clusterEnd = -Infinity
    }
    const used = cluster.filter((c) => c.item.e > item.s).map((c) => c.col)
    let col = 0
    while (used.includes(col)) col++
    cluster.push({ item, col })
    clusterEnd = Math.max(clusterEnd, item.e)
  }
  flush()
  return [...background, ...out]
}

/** Time grid for one or more days, with an hour column per time zone. */
export function TimeGrid({ days, zones, events, onSelect, onSlot, hourPx = 52 }: {
  days: Civil[]
  zones: TzSettings
  events: ScheduleEvent[]
  onSelect: (ev: ScheduleEvent) => void
  /** called with the clicked half-hour when the user may add interviews */
  onSlot?: (at: Date) => void
  hourPx?: number
}) {
  const t = useT()
  const tz = zones.primary
  const gutters = [...zones.extra, { tz, label: '' }] // extras on the left, primary next to the grid
  const bodyRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = hourPx * 7.5 // open around the working day
  }, [hourPx])

  const today = civilOf(now, tz)
  const timed = events.filter((e) => !e.all_day)
  const allDay = events.filter((e) => e.all_day)
  const allDayFor = (day: Civil) =>
    allDay.filter((e) => {
      const [s, en] = allDaySpan(e.start, e.end)
      return cmpC(day, s) >= 0 && cmpC(day, en) < 0
    })
  const first = days[0]
  const cols = `repeat(${gutters.length}, var(--gutter)) repeat(${days.length}, minmax(0, 1fr))`

  const clickSlot = (day: Civil) => (e: MouseEvent<HTMLDivElement>) => {
    if (!onSlot || e.target !== e.currentTarget) return
    const minutes = Math.floor(((e.nativeEvent.offsetY / hourPx) * 60) / 30) * 30
    onSlot(zoned(day, Math.floor(minutes / 60), minutes % 60, tz))
  }

  return (
    <div className="tgrid" style={{ '--hour-h': `${hourPx}px` } as CSSProperties}>
      <div className="tg-row tg-head" style={{ gridTemplateColumns: cols }}>
        {gutters.map((g, i) => (
          <div key={g.tz + i} className={cn('tz-head', i === gutters.length - 1 && 'primary')} title={`${g.tz}${g.label ? ` — ${g.label}` : ''}`}>
            <b>{tzAbbr(g.tz, zoned(first, 12, 0, tz))}</b>
            <span>{g.label || tzCity(g.tz)}</span>
          </div>
        ))}
        {days.map((d) => (
          <div key={keyC(d)} className={cn('dh', sameC(d, today) && 'today')}>
            <span>{fmtC(d, { weekday: 'short' })}</span>
            <b>{d.d}</b>
          </div>
        ))}
      </div>

      {allDay.length > 0 && (
        <div className="tg-row tg-allday" style={{ gridTemplateColumns: cols }}>
          <div className="lbl" style={{ gridColumn: `span ${gutters.length}` }}>{t('common.allDay')}</div>
          {days.map((d) => (
            <div key={keyC(d)} className="ad">
              {allDayFor(d).map((ev) => (
                <div key={ev.id} className="allday-ev" style={{ '--c': personColor(ev.color) } as CSSProperties} title={`${ev.title} · ${ev.person}`} onClick={() => onSelect(ev)}>
                  {ev.title}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="tg-body" ref={bodyRef}>
        <div className="tg-row" style={{ gridTemplateColumns: cols }}>
          {gutters.map((g, gi) => (
            <div key={g.tz + gi} className={cn('hours', gi === gutters.length - 1 && 'primary')}>
              {HOURS.map((h) => {
                if (h === 0) return <div key={h} className="h" />
                const at = zoned(first, h, 0, tz)
                const zoneDay = civilOf(at, g.tz)
                const shift = cmpC(zoneDay, first)
                return (
                  <div key={h} className="h">
                    <span>
                      {hourLabelIn(at, g.tz)}
                      {g.tz !== tz && zparts(at, g.tz).h === 0 && <em>{fmtC(zoneDay, { weekday: 'short' })}</em>}
                      {g.tz !== tz && shift !== 0 && zparts(at, g.tz).h !== 0 && <sup>{shift > 0 ? '+1' : '−1'}</sup>}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
          {days.map((d) => {
            const isToday = sameC(d, today)
            const dayStart = zoned(d, 0, 0, tz).getTime()
            return (
              <div key={keyC(d)} className={cn('day-col', isToday && 'today', onSlot && 'can-add')} onClick={clickSlot(d)}>
                {layoutDay(d, tz, timed, hourPx).map(({ ev, top, height, col, cols: n }) => {
                  const start = new Date(ev.start)
                  const tiny = height < 34
                  return (
                    <div
                      key={ev.id}
                      className={cn('ev', ev.kind === 'interview' && 'interview', ev.status, !ev.busy && ev.kind === 'calendar' && 'free', tiny && 'tiny')}
                      style={{ '--c': personColor(ev.color), top, height: height - 2, left: `calc(${(col / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` } as CSSProperties}
                      title={`${ev.title}\n${timeIn(start, tz)} – ${timeIn(new Date(ev.end), tz)}${ev.person ? `\n${ev.person}` : ''}`}
                      onClick={() => onSelect(ev)}
                    >
                      <b>{ev.kind === 'interview' && <Phone />}{ev.title}</b>
                      <span>{timeIn(start, tz)}{ev.person ? ` · ${ev.person}` : ''}</span>
                    </div>
                  )
                })}
                {isToday && <div className="now-line" style={{ top: ((now.getTime() - dayStart) / 3_600_000) * hourPx }} />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

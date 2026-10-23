import { Phone } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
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
const STEP = 15 // minutes: what drags snap to
const DAY_MIN = 24 * 60
const MIN_MS = 60_000
const DRAG_PX = 4 // movement before a press becomes a drag

type Placed = { ev: ScheduleEvent; top: number; height: number; col: number; cols: number }

/**
 * A drag in progress (Google Calendar style), in minutes from the start of a day:
 * - create: sketching a new range on empty space (a → b, in day i)
 * - move: carrying an interview to another time or day
 * - resize: pulling an interview's bottom edge
 */
type Drag =
  | { kind: 'create'; i: number; a: number; b: number; x0: number; y0: number; moved: boolean }
  | { kind: 'move'; ev: ScheduleEvent; i0: number; m0: number; i: number; m: number; x0: number; y0: number; moved: boolean }
  | { kind: 'resize'; ev: ScheduleEvent; m0: number; m: number; moved: boolean }

const snap = (m: number) => Math.round(m / STEP) * STEP
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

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

/**
 * Time grid for one or more days, with an hour column per time zone.
 *
 * Works like Google Calendar: click empty space to add at that half hour, or
 * press and drag to sketch the range (snapping to 15 minutes); drag an
 * interview to move it (also to another day) and drag its bottom edge to
 * change its length. Esc cancels a drag. Calendar events from connected
 * accounts are read-only.
 */
export function TimeGrid({ days, zones, events, onSelect, onSlot, onChange, hourPx = 52 }: {
  days: Civil[]
  zones: TzSettings
  events: ScheduleEvent[]
  onSelect: (ev: ScheduleEvent) => void
  /** add an interview: a click gives the half hour, a drag the start and end (only when the user may add) */
  onSlot?: (start: Date, end?: Date) => void
  /** an interview was moved or resized (only when the user may edit) */
  onChange?: (ev: ScheduleEvent, start: Date, end: Date) => void
  hourPx?: number
}) {
  const t = useT()
  const tz = zones.primary
  const gutters = [...zones.extra, { tz, label: '' }] // extras on the left, primary next to the grid
  const bodyRef = useRef<HTMLDivElement>(null)
  const colRefs = useRef<(HTMLDivElement | null)[]>([])
  const [now, setNow] = useState(() => new Date())
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const handled = useRef(false) // a mouse press already handled the click
  // moved/resized interviews show at their new time until the refreshed events arrive
  const [pending, setPending] = useState<{ events: ScheduleEvent[]; map: Record<string, { start: string; end: string }> }>({ events, map: {} })
  const overrides = pending.events === events ? pending.map : {}

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = hourPx * 7.5 // open around the working day
  }, [hourPx])

  const update = (d: Drag | null) => {
    dragRef.current = d
    setDrag(d)
  }
  const dayStartMs = (i: number) => zoned(days[i], 0, 0, tz).getTime()
  const toDate = (i: number, min: number) => new Date(dayStartMs(i) + min * MIN_MS)
  // the day column and minute under the pointer
  const pointAt = (x: number, y: number) => {
    const els = colRefs.current
    let i = els.findIndex((el) => {
      if (!el) return false
      const r = el.getBoundingClientRect()
      return x >= r.left && x < r.right
    })
    if (i < 0) i = x < (els[0]?.getBoundingClientRect().left ?? 0) ? 0 : days.length - 1
    const r = els[i]!.getBoundingClientRect()
    return { i, min: clamp(((y - r.top) / hourPx) * 60, 0, DAY_MIN) }
  }

  // while dragging: follow the pointer on the whole window, finish on release, Esc cancels
  const active = drag !== null
  useEffect(() => {
    if (!active) return
    const body = bodyRef.current
    const move = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      // scroll when the pointer nears the top or bottom edge
      if (body) {
        const r = body.getBoundingClientRect()
        if (e.clientY < r.top + 36) body.scrollTop -= 12
        else if (e.clientY > r.bottom - 36) body.scrollTop += 12
      }
      const p = pointAt(e.clientX, e.clientY)
      if (d.kind === 'create') {
        const moved = d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > DRAG_PX
        update({ ...d, b: p.min, moved })
      } else if (d.kind === 'move') {
        const moved = d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > DRAG_PX
        update({ ...d, i: p.i, m: p.min, moved })
      } else {
        update({ ...d, m: p.min, moved: true })
      }
    }
    const up = () => {
      const d = dragRef.current
      update(null)
      if (!d) return
      // the click that follows a release (wherever it lands) was this press: don't open a new slot too
      handled.current = true
      if (d.kind === 'create') {
        if (!d.moved) {
          // a click: the half hour it landed in
          const m = Math.floor(d.a / 30) * 30
          onSlot?.(toDate(d.i, m))
          return
        }
        let a = snap(Math.min(d.a, d.b))
        let b = snap(Math.max(d.a, d.b))
        if (b - a < STEP) b = a + STEP
        if (b > DAY_MIN) [a, b] = [DAY_MIN - (b - a), DAY_MIN]
        onSlot?.(toDate(d.i, a), toDate(d.i, b))
        return
      }
      if (!d.moved) {
        onSelect(d.ev)
        return
      }
      const range = dropRange(d)
      if (!range) return
      setPending({ events, map: { ...overrides, [d.ev.id]: { start: range.start.toISOString(), end: range.end.toISOString() } } })
      onChange?.(d.ev, range.start, range.end)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') update(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', key)
    }
  })

  /** Where a move or resize would put the interview (snapped), or null when nothing changes. */
  function dropRange(d: Drag) {
    if (d.kind === 'create') return null
    const s = new Date(d.ev.start).getTime()
    const e = new Date(d.ev.end).getTime()
    if (d.kind === 'move') {
      const shift = (dayStartMs(d.i) - dayStartMs(d.i0)) + snap(d.m - d.m0) * MIN_MS
      return shift ? { start: new Date(s + shift), end: new Date(e + shift) } : null
    }
    const end = Math.max(e + snap(d.m - d.m0) * MIN_MS, s + STEP * MIN_MS)
    return end !== e ? { start: new Date(s), end: new Date(end) } : null
  }

  const today = civilOf(now, tz)
  const shown = events.map((ev) => (overrides[ev.id] ? { ...ev, ...overrides[ev.id] } : ev))
  const timed = shown.filter((e) => !e.all_day)
  const allDay = shown.filter((e) => e.all_day)
  const allDayFor = (day: Civil) =>
    allDay.filter((e) => {
      const [s, en] = allDaySpan(e.start, e.end)
      return cmpC(day, s) >= 0 && cmpC(day, en) < 0
    })
  const first = days[0]
  const cols = `repeat(${gutters.length}, var(--gutter)) repeat(${days.length}, minmax(0, 1fr))`
  const editable = (ev: ScheduleEvent) => !!onChange && ev.kind === 'interview' && !!ev.interview_id

  // touch keeps the plain tap (a drag would fight scrolling); a mouse press is handled above
  const clickSlot = (day: Civil) => (e: MouseEvent<HTMLDivElement>) => {
    if (handled.current) {
      handled.current = false
      return
    }
    if (!onSlot || e.target !== e.currentTarget) return
    const minutes = Math.floor(((e.nativeEvent.offsetY / hourPx) * 60) / 30) * 30
    onSlot(zoned(day, Math.floor(minutes / 60), minutes % 60, tz))
  }
  const pressSlot = (i: number) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') handled.current = false // a tap goes to the click handler
    if (!onSlot || e.pointerType === 'touch' || e.button !== 0 || e.target !== e.currentTarget) return
    e.preventDefault()
    const p = pointAt(e.clientX, e.clientY)
    update({ kind: 'create', i, a: p.min, b: p.min, x0: e.clientX, y0: e.clientY, moved: false })
  }
  const pressEvent = (ev: ScheduleEvent) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!editable(ev) || e.pointerType === 'touch' || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const p = pointAt(e.clientX, e.clientY)
    update({ kind: 'move', ev, i0: p.i, m0: p.min, i: p.i, m: p.min, x0: e.clientX, y0: e.clientY, moved: false })
  }
  const pressResize = (ev: ScheduleEvent) => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const p = pointAt(e.clientX, e.clientY)
    update({ kind: 'resize', ev, m0: p.min, m: p.min, moved: false })
  }

  // what the drag looks like: the sketched range, or the interview at its new place
  const preview = (() => {
    if (!drag) return null
    if (drag.kind === 'create') {
      if (!drag.moved) return null
      const a = snap(Math.min(drag.a, drag.b))
      const b = Math.max(snap(Math.max(drag.a, drag.b)), a + STEP)
      return { i: drag.i, a, b, ev: null as ScheduleEvent | null }
    }
    if (!drag.moved) return null
    const r = dropRange(drag) ?? { start: new Date(drag.ev.start), end: new Date(drag.ev.end) }
    const i = drag.kind === 'move' ? drag.i : days.findIndex((d) => sameC(d, civilOf(r.start, tz)))
    if (i < 0) return null
    const a = (r.start.getTime() - dayStartMs(i)) / MIN_MS
    return { i, a, b: Math.min(a + (r.end.getTime() - r.start.getTime()) / MIN_MS, DAY_MIN), ev: drag.ev }
  })()
  const lifted = drag && drag.kind !== 'create' && drag.moved ? drag.ev.id : null

  return (
    <div className={cn('tgrid', drag?.moved && 'dragging', drag?.kind === 'resize' && 'resizing')} style={{ '--hour-h': `${hourPx}px` } as CSSProperties}>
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
          {days.map((d, di) => {
            const isToday = sameC(d, today)
            const dayStart = zoned(d, 0, 0, tz).getTime()
            return (
              <div
                key={keyC(d)}
                ref={(el) => {
                  colRefs.current[di] = el
                }}
                className={cn('day-col', isToday && 'today', onSlot && 'can-add')}
                onClick={clickSlot(d)}
                onPointerDown={pressSlot(di)}
              >
                {layoutDay(d, tz, timed, hourPx).map(({ ev, top, height, col, cols: n }) => {
                  const start = new Date(ev.start)
                  const tiny = height < 34
                  const canEdit = editable(ev)
                  return (
                    <div
                      key={ev.id}
                      className={cn('ev', ev.kind === 'interview' && 'interview', ev.status, !ev.busy && ev.kind === 'calendar' && 'free', tiny && 'tiny', canEdit && 'editable', lifted === ev.id && 'lifted')}
                      style={{ '--c': personColor(ev.color), top, height: height - 2, left: `calc(${(col / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` } as CSSProperties}
                      title={`${ev.title}\n${timeIn(start, tz)} – ${timeIn(new Date(ev.end), tz)}${ev.person ? `\n${ev.person}` : ''}`}
                      onPointerDown={pressEvent(ev)}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (!canEdit) onSelect(ev) // editable ones open on a press without a drag
                      }}
                    >
                      <b>{ev.kind === 'interview' && <Phone />}{ev.title}</b>
                      <span>{timeIn(start, tz)}{ev.person ? ` · ${ev.person}` : ''}</span>
                      {canEdit && <div className="ev-resize" onPointerDown={pressResize(ev)} aria-hidden="true" />}
                    </div>
                  )
                })}
                {preview && preview.i === di && (
                  <div
                    className={cn('ev ev-draft', preview.ev && 'interview carry')}
                    style={{ '--c': personColor(preview.ev?.color ?? null), top: (preview.a / 60) * hourPx, height: Math.max(((preview.b - preview.a) / 60) * hourPx - 2, 18), left: 2, right: 2 } as CSSProperties}
                    aria-hidden="true"
                  >
                    <b>{preview.ev ? preview.ev.title : t('sched.newEvent')}</b>
                    <span>{timeIn(toDate(di, preview.a), tz)} – {timeIn(toDate(di, preview.b), tz)}</span>
                  </div>
                )}
                {isToday && <div className="now-line" style={{ top: ((now.getTime() - dayStart) / 3_600_000) * hourPx }} />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

import { Phone } from 'lucide-react'
import { useState, type CSSProperties, type MouseEvent } from 'react'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/modules/calls/lib/people'
import { addDaysC, civilOf, fmtC, keyC, sameC, startOfWeekC, timeIn, type Civil } from '@/modules/calls/lib/tz'
import { eventsByDay } from '@/modules/calls/lib/group'
import type { ScheduleEvent } from '@/modules/calls/types'
import { useT } from '@/modules/calls/i18n'

const MAX_PER_CELL = 3

/** Month grid (6 weeks, Sunday first). Days with many events collapse to "+N more". */
export function MonthView({ month, tz, events, onSelect, onDay, onSlot }: {
  month: Civil // any day in the month
  tz: string
  events: ScheduleEvent[]
  onSelect: (ev: ScheduleEvent) => void
  onDay: (day: Civil) => void
  onSlot?: (at: Civil) => void
}) {
  const t = useT()
  const [today] = useState(() => civilOf(new Date(), tz))
  const start = startOfWeekC({ ...month, d: 1 })
  const cells = Array.from({ length: 42 }, (_, i) => addDaysC(start, i))
  const byDay = eventsByDay(events, tz, cells[0], addDaysC(cells[41], 1))
  const heads = cells.slice(0, 7)

  const clickCell = (d: Civil) => (e: MouseEvent<HTMLDivElement>) => {
    if (onSlot && e.target === e.currentTarget) onSlot(d)
  }

  return (
    <div className="month">
      <div className="month-head">
        {heads.map((d) => <div key={keyC(d)}>{fmtC(d, { weekday: 'short' })}</div>)}
      </div>
      <div className="month-grid">
        {cells.map((d) => {
          const list = byDay.get(keyC(d)) ?? []
          const extra = list.length - MAX_PER_CELL
          return (
            <div key={keyC(d)} className={cn('mcell', d.m !== month.m && 'other', sameC(d, today) && 'today', onSlot && 'can-add')} onClick={clickCell(d)}>
              <button type="button" className="mnum" onClick={() => onDay(d)} aria-label={t('month.open', { date: fmtC(d, { dateStyle: 'full' }) })}>
                {d.d === 1 ? fmtC(d, { month: 'short', day: 'numeric' }) : d.d}
              </button>
              {list.slice(0, extra > 0 ? MAX_PER_CELL - 1 : MAX_PER_CELL).map((ev) => (
                <div
                  key={ev.id}
                  className={cn('mchip', ev.kind, ev.all_day && 'allday', ev.status)}
                  style={{ '--c': personColor(ev.color) } as CSSProperties}
                  title={`${ev.title}${ev.person ? ` · ${ev.person}` : ''}`}
                  onClick={() => onSelect(ev)}
                >
                  {ev.all_day ? null : <i />}
                  {!ev.all_day && <span className="t">{timeIn(new Date(ev.start), tz)}</span>}
                  {ev.kind === 'interview' && <Phone size={11} />}
                  <span className="n">{ev.title}</span>
                </div>
              ))}
              {extra > 0 && (
                <button type="button" className="mmore" onClick={() => onDay(d)}>+{extra + 1}<span className="w">{t('month.more')}</span></button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

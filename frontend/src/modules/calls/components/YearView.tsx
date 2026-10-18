import { useState } from 'react'
import { cn } from '@/core/lib/cn'
import { eventsByDay } from '@/modules/calls/lib/group'
import { addDaysC, civilOf, daysInMonth, fmtC, keyC, sameC, weekdayC, type Civil } from '@/modules/calls/lib/tz'
import type { ScheduleEvent } from '@/modules/calls/types'
import { useT } from '@/modules/calls/i18n'

/** Busy-ness steps: 0, 1–2, 3–4, 5–7, 8+ events. */
/** A Sunday-to-Saturday week (Jan 7–13, 2024), for the weekday initials. */
const WEEK = Array.from({ length: 7 }, (_, i): Civil => ({ y: 2024, m: 1, d: 7 + i }))

const level = (n: number) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 7 ? 3 : 4)

/** Twelve mini months; each day is shaded by how many events it has. */
export function YearView({ year, tz, events, onDay }: { year: number; tz: string; events: ScheduleEvent[]; onDay: (d: Civil) => void }) {
  const t = useT()
  const [today] = useState(() => civilOf(new Date(), tz))
  const byDay = eventsByDay(events, tz, { y: year, m: 1, d: 1 }, { y: year + 1, m: 1, d: 1 })

  return (
    <div className="year-wrap">
      <div className="year">
        {Array.from({ length: 12 }, (_, i) => {
          const m = i + 1
          const first: Civil = { y: year, m, d: 1 }
          const lead = weekdayC(first)
          const days = Array.from({ length: daysInMonth(year, m) }, (_, j) => addDaysC(first, j))
          return (
            <div key={m} className="ymonth">
              <button type="button" className="yname" onClick={() => onDay(first)}>{fmtC(first, { month: 'long' })}</button>
              <div className="ygrid">
                {WEEK.map((c, k) => <span key={k} className="yw">{fmtC(c, { weekday: 'narrow' })}</span>)}
                {Array.from({ length: lead }, (_, k) => <span key={`b${k}`} />)}
                {days.map((d) => {
                  const list = byDay.get(keyC(d)) ?? []
                  const busy = list.filter((e) => e.kind === 'interview' || e.busy).length
                  const interviews = list.filter((e) => e.kind === 'interview').length
                  return (
                    <button
                      key={d.d}
                      type="button"
                      className={cn('yday', `l${level(busy)}`, sameC(d, today) && 'today', interviews > 0 && 'has-iv')}
                      title={interviews
                        ? t('year.titleIv', { date: fmtC(d, { weekday: 'short', month: 'short', day: 'numeric' }), events: t('year.events', { count: busy }), interviews: t('year.interviews', { count: interviews }) })
                        : t('year.title', { date: fmtC(d, { weekday: 'short', month: 'short', day: 'numeric' }), events: t('year.events', { count: busy }) })}
                      onClick={() => onDay(d)}
                    >
                      {d.d}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className="year-legend">
        <span>{t('year.fewer')}</span>
        {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`yday l${l}`} />)}
        <span>{t('year.more')}</span>
        <span className="ml-4 flex items-center gap-1.5"><i className="yday l0 has-iv" /> {t('year.hasInterview')}</span>
      </div>
    </div>
  )
}

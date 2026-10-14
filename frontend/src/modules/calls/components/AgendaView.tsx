import { Phone, Video } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { eventsByDay } from '@/modules/calls/lib/group'
import { personColor } from '@/modules/calls/lib/people'
import { addDaysC, civilOf, fmtC, keyC, sameC, timeIn, type Civil } from '@/modules/calls/lib/tz'
import type { ScheduleEvent } from '@/modules/calls/types'
import { useT } from '@/modules/calls/i18n'
import { InterviewStatusPill } from './bits'

/** Day-by-day list in the primary zone; the default on small screens. */
export function AgendaView({ days, tz, events, onSelect }: { days: Civil[]; tz: string; events: ScheduleEvent[]; onSelect: (ev: ScheduleEvent) => void }) {
  const t = useT()
  const [today] = useState(() => civilOf(new Date(), tz))
  const byDay = eventsByDay(events, tz, days[0], addDaysC(days[days.length - 1], 1))
  const groups = days.map((d) => ({ day: d, items: byDay.get(keyC(d)) ?? [] })).filter((g) => g.items.length)
  if (!groups.length) return <div className="agenda-empty">{t('agenda.empty')}</div>

  return (
    <div className="agenda">
      {groups.map(({ day, items }) => (
        <div key={keyC(day)} className={cn('agenda-day', sameC(day, today) && 'today')}>
          <div className="date">
            <b>{day.d}</b>
            <span>{fmtC(day, { weekday: 'long', month: 'short' })}</span>
          </div>
          <div className="agenda-items">
            {items.map((ev) => (
              <div key={ev.id} className={cn('agenda-item', ev.kind)} style={{ '--c': personColor(ev.color) } as CSSProperties} onClick={() => onSelect(ev)}>
                <div className="t">{ev.all_day ? t('common.allDay') : `${timeIn(new Date(ev.start), tz)} – ${timeIn(new Date(ev.end), tz)}`}</div>
                <div className="w">
                  <b>{ev.kind === 'interview' && <Phone size={13} />}{ev.title}</b>
                  <span>{[ev.person, ev.location].filter(Boolean).join(' · ') || '—'}</span>
                </div>
                <div>
                  {ev.kind === 'interview' && ev.status ? <InterviewStatusPill status={ev.status} /> : ev.meeting_url ? <Video size={16} className="text-muted" /> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

import { addDaysC, allDaySpan, cmpC, civilOf, keyC, zoned, type Civil } from './tz'
import type { ScheduleEvent } from '@/modules/calls/types'

/**
 * Buckets events by the civil day(s) they touch in `tz`, within [from, to).
 * All-day events first, then by start time.
 */
export function eventsByDay(events: ScheduleEvent[], tz: string, from: Civil, to: Civil) {
  const out = new Map<string, ScheduleEvent[]>()
  const push = (c: Civil, ev: ScheduleEvent) => {
    const k = keyC(c)
    const list = out.get(k)
    if (list) list.push(ev)
    else out.set(k, [ev])
  }
  for (const ev of events) {
    let s: Civil
    let e: Civil // exclusive
    if (ev.all_day) {
      ;[s, e] = allDaySpan(ev.start, ev.end)
    } else {
      s = civilOf(new Date(ev.start), tz)
      const end = new Date(ev.end)
      e = civilOf(end, tz)
      // an event ending exactly at midnight doesn't touch the next day
      if (zoned(e, 0, 0, tz).getTime() !== end.getTime() || cmpC(e, s) === 0) e = addDaysC(e, 1)
    }
    if (cmpC(s, from) < 0) s = from
    for (let c = s, n = 0; cmpC(c, e) < 0 && cmpC(c, to) < 0 && n < 400; c = addDaysC(c, 1), n++) push(c, ev)
  }
  for (const list of out.values()) {
    list.sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.start.localeCompare(b.start))
  }
  return out
}

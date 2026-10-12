// Local-time date helpers for the schedule (weeks start on Monday).

export const DAY_MS = 86_400_000

export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes())
}

export function startOfWeek(d: Date) {
  const s = startOfDay(d)
  return addDays(s, -((s.getDay() + 6) % 7))
}

export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** YYYY-MM-DD in local time (for URLs and <input type=date>). */
export function isoDay(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function parseDay(s: string | null): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** HH:MM in local time (for <input type=time>). */
export function hhmm(d: Date) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const fmtTime = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
export const fmtDayShort = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short' })
export const fmtDayLong = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

export function fmtRange(from: Date, toExclusive: Date) {
  const last = addDays(toExclusive, -1)
  const md = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const sameMonth = from.getMonth() === last.getMonth() && from.getFullYear() === last.getFullYear()
  return `${md(from)} – ${sameMonth ? last.getDate() : md(last)}, ${last.getFullYear()}`
}

export function fmtTimeRange(start: Date, end: Date) {
  return `${fmtTime(start)} – ${fmtTime(end)}`
}

/** "in 2 h", "in 3 d", "now" — for upcoming lists. */
export function fromNow(d: Date, now = new Date()) {
  const m = Math.round((d.getTime() - now.getTime()) / 60000)
  if (m < -1) return 'started'
  if (m <= 1) return 'now'
  if (m < 60) return `in ${m} min`
  if (m < 60 * 24) return `in ${Math.round(m / 60)} h`
  return `in ${Math.round(m / 1440)} d`
}

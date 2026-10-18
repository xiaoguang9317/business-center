// Time-zone-aware calendar math on top of Intl (no library).
//
// A Civil date is a calendar day with no time zone ({y, m: 1–12, d}). The
// schedule is laid out in one *primary* zone: a day column is the span
// between local midnights in that zone, which is 23–25 h around DST changes.

import { intlLocale } from '@/core/i18n/locale'

export type Civil = { y: number; m: number; d: number }

const pad = (n: number) => String(n).padStart(2, '0')

const formatters = new Map<string, Intl.DateTimeFormat>()
function partsFormatter(tz: string) {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    formatters.set(tz, f)
  }
  return f
}

/** Wall-clock fields of an instant in a zone. */
export function zparts(date: Date, tz: string) {
  const out: Record<string, number> = {}
  for (const p of partsFormatter(tz).formatToParts(date)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value)
  }
  return { y: out.year, m: out.month, d: out.day, h: out.hour % 24, mi: out.minute, s: out.second }
}

/** UTC offset of a zone at an instant, in minutes (e.g. +240 for UTC+4). */
export function offsetMin(date: Date, tz: string) {
  const p = zparts(date, tz)
  const asUTC = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s)
  return Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000)
}

/** The instant when the wall clock in `tz` shows civil date c at h:mi. */
export function zoned(c: Civil, h: number, mi: number, tz: string): Date {
  const guess = Date.UTC(c.y, c.m - 1, c.d, h, mi)
  const off = offsetMin(new Date(guess), tz)
  let t = guess - off * 60000
  const off2 = offsetMin(new Date(t), tz) // corrects across a DST change
  if (off2 !== off) t = guess - off2 * 60000
  return new Date(t)
}

export const civilOf = (date: Date, tz: string): Civil => {
  const p = zparts(date, tz)
  return { y: p.y, m: p.m, d: p.d }
}

export function addDaysC(c: Civil, n: number): Civil {
  const t = new Date(Date.UTC(c.y, c.m - 1, c.d + n))
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

export function addMonthsC(c: Civil, n: number): Civil {
  const t = new Date(Date.UTC(c.y, c.m - 1 + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: Math.min(c.d, last) }
}

/** 0 = Sunday … 6 = Saturday (weeks start on Sunday). */
export const weekdayC = (c: Civil) => new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay()
export const startOfWeekC = (c: Civil) => addDaysC(c, -weekdayC(c))
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export const sameC = (a: Civil, b: Civil) => a.y === b.y && a.m === b.m && a.d === b.d
export const cmpC = (a: Civil, b: Civil) => a.y - b.y || a.m - b.m || a.d - b.d
export const keyC = (c: Civil) => `${c.y}-${pad(c.m)}-${pad(c.d)}`

export function parseC(s: string | null | undefined): Civil | null {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null
}

/** Format a civil date (zone-independent). */
export const fmtC = (c: Civil, opts: Intl.DateTimeFormatOptions) =>
  new Date(Date.UTC(c.y, c.m - 1, c.d, 12)).toLocaleDateString(intlLocale(), { ...opts, timeZone: 'UTC' })

/** Format an instant as seen in a zone. */
export const fmtIn = (date: Date, tz: string, opts: Intl.DateTimeFormatOptions) =>
  date.toLocaleString(intlLocale(), { ...opts, timeZone: tz })

/** "9:30 AM" in a zone. */
export const timeIn = (date: Date, tz: string) => fmtIn(date, tz, { hour: 'numeric', minute: '2-digit' })

/** Hour label for a gutter: "5 PM", or "5:30 PM" for half-hour zones. */
export function hourLabelIn(date: Date, tz: string) {
  return zparts(date, tz).mi === 0 ? fmtIn(date, tz, { hour: 'numeric' }) : timeIn(date, tz)
}

/** Short zone name at an instant: "GMT+4", "EDT", "CET". */
export function tzAbbr(tz: string, at = new Date()) {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')
  return part?.value ?? tz
}

/** "UTC+5:30" */
export function offsetLabel(min: number) {
  const sign = min < 0 ? '−' : '+'
  const a = Math.abs(min)
  return `UTC${sign}${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ''}`
}

/** "America/New_York" → "New York" */
export const tzCity = (tz: string) => (tz.split('/').pop() ?? tz).replace(/_/g, ' ')

export const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export function validTz(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function allTimeZones(): string[] {
  const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf
  const list = fn ? fn('timeZone') : []
  return list.includes('UTC') ? list : ['UTC', ...list]
}

/** Civil dates of an all-day event (Google sends floating dates as UTC midnights). */
export function allDaySpan(startISO: string, endISO: string): [Civil, Civil] {
  const s = new Date(startISO)
  const e = new Date(endISO)
  return [
    { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1, d: s.getUTCDate() },
    { y: e.getUTCFullYear(), m: e.getUTCMonth() + 1, d: e.getUTCDate() }, // exclusive
  ]
}

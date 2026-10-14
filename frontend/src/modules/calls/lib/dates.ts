// Local-time date helpers for the schedule (weeks start on Monday).

import { intlLocale } from '@/core/i18n/locale'
import { t } from '@/modules/calls/i18n'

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

export const fmtTime = (d: Date) => d.toLocaleTimeString(intlLocale(), { hour: 'numeric', minute: '2-digit' })
export const fmtDayShort = (d: Date) => d.toLocaleDateString(intlLocale(), { weekday: 'short' })
export const fmtDayLong = (d: Date) => d.toLocaleDateString(intlLocale(), { weekday: 'long', month: 'long', day: 'numeric' })

export function fmtRange(from: Date, toExclusive: Date) {
  // "Oct 5 – 11, 2026" / "2026年10月5日至11日"
  return new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(from, addDays(toExclusive, -1))
}

export function fmtTimeRange(start: Date, end: Date) {
  return `${fmtTime(start)} – ${fmtTime(end)}`
}

/** "in 2 h", "in 3 d", "now" — for upcoming lists. */
export function fromNow(d: Date, now = new Date()) {
  const m = Math.round((d.getTime() - now.getTime()) / 60000)
  if (m < -1) return t('rel.started')
  if (m <= 1) return t('rel.now')
  if (m < 60) return t('rel.min', { n: m })
  if (m < 60 * 24) return t('rel.h', { n: Math.round(m / 60) })
  return t('rel.d', { n: Math.round(m / 1440) })
}

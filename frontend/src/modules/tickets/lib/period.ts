import { intlLocale } from '@/core/i18n/locale'
import { toISODate } from '@/core/lib/format'
import { t } from '@/modules/tickets/i18n'
import type { Period, Priority, Status } from '@/modules/tickets/types'

export const PERIODS: Period[] = ['day', 'week', 'month', 'year']
export const STATUSES: Status[] = ['todo', 'doing', 'done']
export const PRIORITIES: Priority[] = ['high', 'medium', 'low']

export const isPeriod = (s: string | null | undefined): s is Period => !!s && (PERIODS as string[]).includes(s)

/** "2026-10-16" → local midnight */
export const parseDay = (s: string) => new Date(`${s}T00:00:00`)

/** The first day of the period `d` is in — mirrors the server's startOf. */
export function startOf(period: Period, d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (period === 'week') x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  if (period === 'month') x.setDate(1)
  if (period === 'year') x.setMonth(0, 1)
  return x
}

/** Moves a period start by n periods. */
export function shift(period: Period, start: Date, n: number) {
  const x = new Date(start)
  if (period === 'day') x.setDate(x.getDate() + n)
  if (period === 'week') x.setDate(x.getDate() + 7 * n)
  if (period === 'month') x.setMonth(x.getMonth() + n, 1)
  if (period === 'year') x.setFullYear(x.getFullYear() + n, 0, 1)
  return x
}

export const todayISO = () => toISODate(new Date())
export const startISO = (period: Period, d: Date | string) => toISODate(startOf(period, typeof d === 'string' ? parseDay(d) : d))

/** "Today" / "This week"… for the current period, otherwise its dates. */
export function periodLabel(period: Period, start: string, opts: { relative?: boolean } = {}) {
  const s = parseDay(start)
  const now = new Date()
  if (opts.relative !== false) {
    const cur = startISO(period, now)
    if (start === cur) return t(`current.${period}`)
    if (start === toISODate(shift(period, parseDay(cur), -1))) return t(`previous.${period}`)
    if (start === toISODate(shift(period, parseDay(cur), 1))) return t(`next.${period}`)
  }
  const L = intlLocale()
  switch (period) {
    case 'day':
      return s.toLocaleDateString(L, { weekday: 'short', month: 'short', day: 'numeric', year: s.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
    case 'week': {
      const e = new Date(s)
      e.setDate(e.getDate() + 6)
      const sameMonth = e.getMonth() === s.getMonth()
      const a = s.toLocaleDateString(L, { month: 'short', day: 'numeric' })
      const b = e.toLocaleDateString(L, sameMonth && L.startsWith('en') ? { day: 'numeric' } : { month: 'short', day: 'numeric' })
      return `${a} – ${b}`
    }
    case 'month':
      return s.toLocaleDateString(L, { month: 'long', year: 'numeric' })
    case 'year':
      return String(s.getFullYear())
  }
}

/** The full date span, e.g. for a tooltip: "Oct 12 – Oct 18, 2026". */
export function periodRange(period: Period, start: string) {
  const s = parseDay(start)
  const e = new Date(shift(period, s, 1))
  e.setDate(e.getDate() - 1)
  const L = intlLocale()
  if (period === 'day') return s.toLocaleDateString(L, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  return `${s.toLocaleDateString(L, { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString(L, { year: 'numeric', month: 'short', day: 'numeric' })}`
}

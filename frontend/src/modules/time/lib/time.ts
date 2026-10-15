import { useEffect, useState } from 'react'
import { intlLocale } from '@/core/i18n/locale'
import { toISODate } from '@/core/lib/format'
import { t } from '@/modules/time/i18n'
import type { Entry } from '@/modules/time/types'

/** Local midnight of the day `d` falls on. */
export function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

/** `n` calendar days later (local; safe across daylight-saving changes). */
export function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** Monday of the week `d` is in. */
export function startOfWeek(d: Date) {
  const x = startOfDay(d)
  return addDays(x, -((x.getDay() + 6) % 7))
}

/** "2026-10-15" → local midnight of that day. */
export const parseDay = (s: string) => new Date(`${s}T00:00:00`)
export const dayKey = (d: Date) => toISODate(d)

/** Seconds an entry covers inside [from, to) — the running one up to `now`. */
export function secondsIn(e: Entry, from: number, to: number, now: number) {
  const s = Math.max(Date.parse(e.started_at), from)
  const end = Math.min(e.ended_at ? Date.parse(e.ended_at) : now, to, now)
  return end > s ? (end - s) / 1000 : 0
}

export type Daily = {
  /** the days, oldest first (YYYY-MM-DD) */
  days: string[]
  /** seconds per category for each day */
  perDay: Record<string, number>[]
  /** seconds per category over the whole range */
  totals: Record<string, number>
  total: number
}

/**
 * Splits entries into local days (an entry over midnight counts on both days)
 * and sums the seconds per category.
 */
export function daily(entries: Entry[], from: Date, days: number, now = Date.now()): Daily {
  const starts = Array.from({ length: days + 1 }, (_, i) => addDays(from, i).getTime())
  const perDay = Array.from({ length: days }, () => ({}) as Record<string, number>)
  const totals: Record<string, number> = {}
  let total = 0
  for (const e of entries) {
    for (let i = 0; i < days; i++) {
      const s = secondsIn(e, starts[i], starts[i + 1], now)
      if (!s) continue
      perDay[i][e.category_id] = (perDay[i][e.category_id] ?? 0) + s
      totals[e.category_id] = (totals[e.category_id] ?? 0) + s
      total += s
    }
  }
  return { days: starts.slice(0, days).map((ms) => dayKey(new Date(ms))), perDay, totals, total }
}

/** "1h 25m", "25m", "0m" — for totals. */
export function fmtDuration(sec: number) {
  const mins = Math.floor(sec / 60)
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h && m) return t('dur.hm', { h, m })
  if (h) return t('dur.h', { h })
  return t('dur.m', { m })
}

/** "1:05:09" / "05:09" — the running clock. */
export function fmtClock(sec: number) {
  const s = Math.max(0, Math.floor(sec))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const body = `${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
  return h ? `${h}:${body}` : body
}

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' })
export const fmtDay = (d: Date, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  d.toLocaleDateString(intlLocale(), o)

/** The current time, re-rendering every `ms` while `on`. */
export function useNow(ms = 1000, on = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(id)
  }, [ms, on])
  return now
}

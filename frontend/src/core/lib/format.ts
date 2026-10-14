import { intlLocale } from '@/core/i18n/locale'
import { t } from '@/core/i18n/strings'

const nfCache = new Map<string, Intl.NumberFormat>()

/** Number formatter for the current language: `nf.format(1234)`. */
export const nf = {
  format(n: number | bigint) {
    const tag = intlLocale()
    let f = nfCache.get(tag)
    if (!f) nfCache.set(tag, (f = new Intl.NumberFormat(tag)))
    return f.format(n)
  },
}

export function fmtDate(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(intlLocale(), { year: 'numeric', month: 'short', day: 'numeric' })
}

export function fmtDateTime(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(intlLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** "just now", "5m ago", "3h ago", "2d ago" (刚刚, 5 分钟前…); older dates are shown in full. */
export function relTime(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 45) return t('time.justNow')
  if (s < 3600) return t('time.minutes', { n: Math.max(1, Math.round(s / 60)) })
  if (s < 86400) return t('time.hours', { n: Math.round(s / 3600) })
  if (s < 86400 * 30) return t('time.days', { n: Math.round(s / 86400) })
  return fmtDate(iso)
}

export function initials(s: string) {
  return (
    (s || '?')
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || '?'
  )
}

/** YYYY-MM-DD for a date `days` from today (local time). */
export function isoDateFromToday(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export function toISODate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

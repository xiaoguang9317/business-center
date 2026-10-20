import { useSearchParams } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { isoDateFromToday, toISODate } from '@/core/lib/format'

export const ISO = /^\d{4}-\d{2}-\d{2}$/
const DEFAULT_DAYS = 30
export const MAX_SPAN = 365 // from … to inclusive = 366 days at most

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}
export const fmtDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric', year: 'numeric' })

/**
 * A card's own inclusive date range in the URL (?<prefix>from=&<prefix>to=),
 * default the last 30 days, at most a year, never past today.
 */
export function useDateRange(prefix: string) {
  const [params, setParams] = useSearchParams()
  const today = isoDateFromToday(0)
  const defFrom = addDays(today, -(DEFAULT_DAYS - 1))
  const qFrom = params.get(`${prefix}from`) ?? ''
  const qTo = params.get(`${prefix}to`) ?? ''
  const valid = ISO.test(qFrom) && ISO.test(qTo) && qFrom <= qTo && qTo <= today && qFrom >= addDays(qTo, -MAX_SPAN)
  const from = valid ? qFrom : defFrom
  const to = valid ? qTo : today
  const setRange = (f: string, tt: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (tt === today && f === defFrom) {
        n.delete(`${prefix}from`)
        n.delete(`${prefix}to`)
      } else {
        n.set(`${prefix}from`, f)
        n.set(`${prefix}to`, tt)
      }
      return n
    }, { replace: true })
  return { from, to, today, setRange }
}

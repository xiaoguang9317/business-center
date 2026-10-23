import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Timer } from 'lucide-react'
import type { CSSProperties } from 'react'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { Button } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { responseTimesQuery } from '@/modules/jobs/api'
import { DateRangeInputs } from '@/modules/jobs/components/DateRange'
import { fmtDay, useDateRange } from '@/modules/jobs/lib/dateRange'
import { useT } from '@/modules/jobs/i18n'
import { regionLabel } from '@/modules/jobs/lib/regions'
import type { RegionResponse } from '@/modules/jobs/types'

const one = (v: number) => new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(v)
const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v)

/** "5 h" under two days, else "3.2 days"; "—" when there's nothing to measure. */
function useDuration() {
  const t = useT()
  return (hours: number | null): string => {
    if (hours === null) return '—'
    if (hours < 1) return t('rt.underHour')
    if (hours < 48) return t('rt.hours', { n: Math.round(hours) })
    return t('rt.days', { n: one(hours / 24) })
  }
}

/** The region's zone as in the hourly chart: "US Eastern · EDT". */
function zoneText(t: ReturnType<typeof useT>, r: RegionResponse) {
  const offset = r.utc_offset.replace(/^-/, '−')
  const abbr = /^[A-Za-z]+$/.test(r.tz_abbr) ? r.tz_abbr : r.region === 'LATAM' ? 'BRT' : `UTC${offset}`
  return t('hourly.zoneShort', { name: t(`hourly.tz.${r.region}`), abbr })
}

/**
 * "Time to response" card: per region, how long applications wait from being
 * made to their first answer (an interview stage or a rejection, changed by
 * hand) — average with a bar, median, and the average to an interview and to
 * a rejection. Its own date range (?rfrom=&rto=), read in each region's zone.
 */
export function ResponseTimesCard() {
  const t = useT()
  const dur = useDuration()
  const range = useDateRange('r')
  const { from, to } = range
  const q = useQuery(responseTimesQuery({ from, to }))
  const d = q.data
  const rows = d?.regions ?? []
  const max = Math.max(0, ...rows.map((r) => r.answered.avg_hours ?? 0))
  const any = rows.some((r) => r.applications > 0)

  return (
    <Card spotlight className="mb-4">
      <CardHeader title={t('rt.title')} subtitle={t('rt.subtitle', { from: fmtDay(from), to: fmtDay(to) })} />
      <div className="jhour-controls">
        <DateRangeInputs range={range} />
      </div>
      {q.error && !d ? (
        <EmptyState icon={AlertTriangle} title={t('rt.loadFailed')} className="py-10!" action={<Button onClick={() => q.refetch()}>{t('common.retry')}</Button>}>
          {q.error.message}
        </EmptyState>
      ) : !d ? (
        <div className="px-5 pb-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>
      ) : !any ? (
        <EmptyState icon={Timer} title={t('rt.empty')} className="py-12!">{t('rt.emptyBody')}</EmptyState>
      ) : (
        <>
          <div className={cn('table-wrap jrt', q.isPlaceholderData && 'is-dim')}>
            <table className="t">
              <thead>
                <tr>
                  <th>{t('rt.region')}</th>
                  <th>{t('rt.avg')}</th>
                  <th className="num">{t('rt.median')}</th>
                  <th className="num">{t('rt.toInterview')}</th>
                  <th className="num">{t('rt.toRejection')}</th>
                  <th className="num">{t('rt.answered')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const avg = r.answered.avg_hours
                  return (
                    <tr key={r.region} className="cursor-default!">
                      <td>
                        <div className="font-medium">{regionLabel(r.region)}</div>
                        <div className="sub">{zoneText(t, r)}</div>
                      </td>
                      <td>
                        <div className="jrt-avg">
                          <span className="track" aria-hidden="true">
                            {avg !== null && max > 0 && <span className="bar" style={{ '--w': `${(avg / max) * 100}%` } as CSSProperties} />}
                          </span>
                          <b>{avg === null ? '—' : <AnimatedNumber value={avg} format={dur} />}</b>
                        </div>
                      </td>
                      <td className="num">{dur(r.answered.median_hours)}</td>
                      <td className="num" title={t('rt.countOf', { n: nf.format(r.interview.count) })}>{dur(r.interview.avg_hours)}</td>
                      <td className="num" title={t('rt.countOf', { n: nf.format(r.rejection.count) })}>{dur(r.rejection.avg_hours)}</td>
                      <td className="num">
                        {r.applications ? (
                          <>
                            <div>{t('rt.ofApps', { n: nf.format(r.answered.count), total: nf.format(r.applications) })} <span className="muted">· {pct(r.answered.count / r.applications)}</span></div>
                            <div className="sub">
                              {t('rt.rest', { waiting: nf.format(r.waiting), none: nf.format(r.no_response) })}
                              {r.undated > 0 && ` · ${t('rt.undated', { n: nf.format(r.undated) })}`}
                            </div>
                          </>
                        ) : (
                          <span className="muted">{t('rt.noApps')}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="jhour-note">{t('rt.note')}</p>
        </>
      )}
    </Card>
  )
}

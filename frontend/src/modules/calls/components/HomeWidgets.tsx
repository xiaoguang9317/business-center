import { useQuery } from '@tanstack/react-query'
import { CalendarClock, PhoneCall } from 'lucide-react'
import { nf } from '@/core/lib/format'
import { LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState } from '@/ui/display'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { statsQuery } from '@/modules/calls/api'
import { intlLocale } from '@/core/i18n/locale'
import { fmtTimeRange, fromNow } from '@/modules/calls/lib/dates'
import { useT } from '@/modules/calls/i18n'

export function InterviewsKpi() {
  const t = useT()
  const { data: s } = useQuery(statsQuery)
  if (!s) return <KpiSkeleton />
  return (
    <Kpi
      icon={PhoneCall}
      label={t('home.kpiLabel')}
      value={nf.format(s.today)}
      hint={<>{t.rich('home.kpiWeek', { b: (c) => <b>{c}</b> }, { count: s.this_week })}{s.failing_connections ? <> · {t.rich('home.kpiFailing', { bad: (c) => <b className="text-bad">{c}</b> }, { count: s.failing_connections })}</> : null}</>}
      to="/calls"
    />
  )
}

export function UpcomingInterviewsPanel() {
  const t = useT()
  const { data: s } = useQuery(statsQuery)
  return (
    <Card>
      <CardHeader title={t('home.upcoming')} subtitle={t('home.upcomingSub')} action={<LinkButton to="/calls/interviews" size="sm">{t('common.all')}</LinkButton>} />
      {!s ? (
        <div className="h-32" />
      ) : s.upcoming.length ? (
        <ul className="activity">
          {s.upcoming.map((iv) => {
            const start = new Date(iv.starts_at)
            return (
              <li key={iv.id}>
                <span className="dot" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><CalendarClock /></span>
                <div className="what">
                  <b className="font-sans! text-[13px]! font-semibold!">{iv.candidate_name}</b>
                  <span>
                    {start.toLocaleDateString(intlLocale(), { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTimeRange(start, new Date(iv.ends_at))}
                    {iv.interviewer_name && ` · ${iv.interviewer_name}`}
                  </span>
                </div>
                <time dateTime={iv.starts_at}>{fromNow(start)}</time>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon={PhoneCall} title={t('home.emptyTitle')} className="py-8!">{t('home.emptyBody')}</EmptyState>
      )}
    </Card>
  )
}

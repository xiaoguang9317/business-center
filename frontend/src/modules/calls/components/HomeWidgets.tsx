import { useQuery } from '@tanstack/react-query'
import { CalendarClock, PhoneCall } from 'lucide-react'
import { Fragment } from 'react'
import { nf } from '@/core/lib/format'
import { LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState } from '@/ui/display'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { statsQuery } from '@/modules/calls/api'
import { intlLocale } from '@/core/i18n/locale'
import { fmtTimeRange, fromNow } from '@/modules/calls/lib/dates'
import { personColor } from '@/modules/calls/lib/people'
import { useT } from '@/modules/calls/i18n'

const TOP_PEOPLE = 3

/** Today's interviews: Business Center interviews plus timed, busy events in connected calendars. */
export function InterviewsKpi() {
  const t = useT()
  const { data: s } = useQuery(statsQuery)
  if (!s) return <KpiSkeleton />
  const people = (s.people_today ?? []).filter((p) => p.count > 0)
  const top = people.slice(0, TOP_PEOPLE)
  const more = people.length - top.length
  const week = s.this_week + (s.meetings_week ?? 0)
  return (
    <Kpi
      icon={PhoneCall}
      label={t('home.kpiLabel')}
      value={nf.format(s.today + (s.meetings_today ?? 0))}
      hint={
        <>
          {top.length ? (
            <>
              {top.map((p, i) => (
                <Fragment key={p.connection_id}>
                  {i > 0 && ' · '}
                  <span className="inline-flex items-center gap-1">
                    <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: personColor(p.color) }} />
                    {p.person} <b>{nf.format(p.count)}</b>
                  </span>
                </Fragment>
              ))}
              {more > 0 && <> · {t('home.kpiMore', { count: more })}</>}
            </>
          ) : (
            t('home.kpiNone')
          )}
          {' · '}
          {t.rich('home.kpiWeek', { b: (c) => <b>{c}</b> }, { count: week })}
          {s.failing_connections ? <> · {t.rich('home.kpiFailing', { bad: (c) => <b className="text-bad">{c}</b> }, { count: s.failing_connections })}</> : null}
        </>
      }
      to="/calls"
    />
  )
}

/** The next interviews from connected calendars and Business Center. */
export function UpcomingInterviewsPanel() {
  const t = useT()
  const { data: s } = useQuery(statsQuery)
  return (
    <Card>
      <CardHeader title={t('home.upcoming')} subtitle={t('home.upcomingSub')} action={<LinkButton to="/calls" size="sm">{t('common.all')}</LinkButton>} />
      {!s ? (
        <div className="h-32" />
      ) : s.agenda?.length ? (
        <ul className="activity">
          {s.agenda.map((e) => {
            const start = new Date(e.start)
            const c = personColor(e.color)
            return (
              <li key={e.id}>
                <span className="dot" style={{ background: `color-mix(in srgb, ${c} 16%, transparent)`, color: c }}><CalendarClock /></span>
                <div className="what">
                  <b className="font-sans! text-[13px]! font-semibold!">{e.kind === 'interview' ? e.candidate || e.title : e.title}</b>
                  <span>
                    {start.toLocaleDateString(intlLocale(), { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTimeRange(start, new Date(e.end))}
                    {e.person && (
                      <>
                        {' · '}
                        <span className="inline-flex items-center gap-1">
                          <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: c }} />
                          {e.person}
                        </span>
                      </>
                    )}
                  </span>
                </div>
                <time dateTime={e.start}>{fromNow(start)}</time>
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

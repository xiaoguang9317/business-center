import { useQuery } from '@tanstack/react-query'
import { CalendarClock, PhoneCall } from 'lucide-react'
import { nf } from '@/core/lib/format'
import { LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState } from '@/ui/display'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { statsQuery } from '@/modules/calls/api'
import { fmtTimeRange, fromNow } from '@/modules/calls/lib/dates'

export function InterviewsKpi() {
  const { data: s } = useQuery(statsQuery)
  if (!s) return <KpiSkeleton />
  return (
    <Kpi
      icon={PhoneCall}
      label="Interviews today"
      value={nf.format(s.today)}
      hint={<><b>{s.this_week}</b> in the next 7 days{s.failing_connections ? <> · <b className="text-bad">{s.failing_connections}</b> calendar needs reconnecting</> : null}</>}
      to="/calls"
    />
  )
}

export function UpcomingInterviewsPanel() {
  const { data: s } = useQuery(statsQuery)
  return (
    <Card>
      <CardHeader title="Upcoming interviews" subtitle="Call Manager · next 5" action={<LinkButton to="/calls/interviews" size="sm">All</LinkButton>} />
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
                    {start.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTimeRange(start, new Date(iv.ends_at))}
                    {iv.interviewer_name && ` · ${iv.interviewer_name}`}
                  </span>
                </div>
                <time dateTime={iv.starts_at}>{fromNow(start)}</time>
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState icon={PhoneCall} title="Nothing scheduled" className="py-8!">Interviews you schedule show up here.</EmptyState>
      )}
    </Card>
  )
}

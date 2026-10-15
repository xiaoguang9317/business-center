import { useQuery } from '@tanstack/react-query'
import { BriefcaseBusiness } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { fmtDateTime, relTime } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { EmptyState, Skeleton } from '@/ui/display'
import { applicationsQuery } from '@/modules/jobs/api'
import { SourceBadge, StagePill } from '@/modules/jobs/components/bits'
import { useT } from '@/modules/jobs/i18n'
import { appWhat } from '@/modules/jobs/lib/stages'

/** The latest applications across all profiles. */
export function RecentApplications({ limit = 10 }: { limit?: number }) {
  const t = useT()
  const { data, error } = useQuery(applicationsQuery({ limit }))
  if (error && !data) return <p className="px-5 py-6 text-[13px] text-bad">{error.message}</p>
  if (!data) return <div className="px-5 py-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
  if (!data.items.length) {
    return (
      <EmptyState icon={BriefcaseBusiness} title={t('recent.empty')} className="py-10!">
        {t.rich('recent.emptyBody', { a: (c) => <Link to="/jobs/profiles">{c}</Link> })}
      </EmptyState>
    )
  }
  return (
    <ul className="jrecent">
      {data.items.map((a) => (
        <li key={a.id}>
          <span className="pdot" style={{ '--c': personColor(a.color) } as CSSProperties} />
          <div className="what">
            <b>{appWhat(a) || t('apps.untitled')}</b>
            <span className="sub">
              <span className="truncate">{a.profile_name}</span>
              <SourceBadge source={a.source} kind={a.source_kind} tld={a.tld} />
            </span>
          </div>
          <StagePill stage={a.stage} />
          <time dateTime={a.occurred_at} title={fmtDateTime(a.occurred_at)}>{relTime(a.occurred_at)}</time>
        </li>
      ))}
    </ul>
  )
}

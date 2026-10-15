import { useQuery } from '@tanstack/react-query'
import { BriefcaseBusiness } from 'lucide-react'
import type { ReactNode } from 'react'
import { nf } from '@/core/lib/format'
import { LinkButton } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/display'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { statsQuery } from '@/modules/jobs/api'
import { RecentApplications } from '@/modules/jobs/components/RecentApplications'
import { useT } from '@/modules/jobs/i18n'

const SPARK_DAYS = 14

/** Applications this week and today, with a two-week trend. */
export function ApplicationsKpi() {
  const t = useT()
  const { data: s } = useQuery(statsQuery(SPARK_DAYS))
  if (!s) return <KpiSkeleton />
  const perDay = s.dates.map((_, i) => s.series.reduce((a, x) => a + (x.applied[i] ?? 0), 0))
  const b = (c: ReactNode) => <b>{c}</b>
  return (
    <Kpi
      icon={BriefcaseBusiness}
      label={t('home.kpiLabel')}
      value={nf.format(s.totals.week)}
      spark={perDay}
      hint={
        <>
          {t.rich('home.kpiHint', { b }, { today: nf.format(s.totals.today), interviews: nf.format(s.totals.interview) })}
          {s.failing_mailboxes > 0 && <> · {t.rich('home.kpiFailing', { bad: (c) => <b className="text-bad">{c}</b> }, { count: s.failing_mailboxes })}</>}
        </>
      }
      to="/jobs"
    />
  )
}

/** The latest applications. */
export function RecentApplicationsPanel() {
  const t = useT()
  return (
    <Card className="h-full">
      <CardHeader title={t('recent.title')} subtitle={t('recent.subtitle')} action={<LinkButton to="/jobs/applications" size="sm">{t('recent.all')}</LinkButton>} />
      <RecentApplications limit={5} />
    </Card>
  )
}

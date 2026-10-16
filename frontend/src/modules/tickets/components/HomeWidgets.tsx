import { useQuery } from '@tanstack/react-query'
import { Ticket } from 'lucide-react'
import type { ReactNode } from 'react'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { summaryQuery } from '@/modules/tickets/api'
import { useT } from '@/modules/tickets/i18n'
import { todayISO } from '@/modules/tickets/lib/period'

/** Today's tickets done, with this week and month underneath. */
export function TicketsTodayKpi() {
  const t = useT()
  const { data: s } = useQuery(summaryQuery(todayISO()))
  if (!s) return <KpiSkeleton />
  const b = (c: ReactNode) => <b>{c}</b>
  return (
    <Kpi
      icon={Ticket}
      label={t('home.kpiLabel')}
      value={`${s.day.done} / ${s.day.total}`}
      hint={t.rich('home.kpiHint', { b }, { wd: s.week.done, wt: s.week.total, md: s.month.done, mt: s.month.total })}
      to="/tickets"
    />
  )
}

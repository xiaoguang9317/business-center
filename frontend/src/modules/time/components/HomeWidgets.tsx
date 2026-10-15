import { useQuery } from '@tanstack/react-query'
import { Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { categoriesQuery, entriesQuery, timerQuery } from '@/modules/time/api'
import { useT } from '@/modules/time/i18n'
import { addDays, daily, fmtDuration, startOfDay, useNow } from '@/modules/time/lib/time'

const DAYS = 14

/** Time tracked today, a two-week trend, and what's running or how many goals are met. */
export function TimeTodayKpi() {
  const t = useT()
  const now = useNow(60_000)
  const today = startOfDay(new Date(now))
  const from = addDays(today, -(DAYS - 1))
  const to = addDays(today, 1)
  const entries = useQuery(entriesQuery(from, to))
  const cats = useQuery(categoriesQuery)
  const timer = useQuery(timerQuery)
  const d = entries.data ? daily(entries.data, from, DAYS, now) : null
  if (!d || !cats.data) return <KpiSkeleton />

  const todayTotals = d.perDay[DAYS - 1]
  const todaySecs = Object.values(todayTotals).reduce((a, v) => a + v, 0)
  const withGoal = cats.data.filter((c) => !c.archived && c.daily_goal_minutes > 0)
  const met = withGoal.filter((c) => (todayTotals[c.id] ?? 0) >= c.daily_goal_minutes * 60).length
  const running = timer.data?.running ? cats.data.find((c) => c.id === timer.data?.running?.category_id) : undefined
  const b = (c: ReactNode) => <b>{c}</b>
  return (
    <Kpi
      icon={Timer}
      label={t('home.kpiLabel')}
      value={fmtDuration(todaySecs)}
      spark={d.perDay.map((x) => Object.values(x).reduce((a, v) => a + v, 0) / 3600)}
      hint={running ? t.rich('home.kpiRunning', { b }, { name: running.name }) : t.rich('home.kpiGoals', { b }, { met, total: withGoal.length })}
      to="/time"
    />
  )
}

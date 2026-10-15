import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarDays, Clock, Target, Trophy } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { nf } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { Button } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { categoriesQuery, entriesQuery } from '@/modules/time/api'
import { CategoryIcon } from '@/modules/time/components/bits'
import { DayChart } from '@/modules/time/components/DayChart'
import { useT } from '@/modules/time/i18n'
import { addDays, daily, fmtDuration, startOfDay, useNow } from '@/modules/time/lib/time'

const RANGES = ['7', '14', '30', '90'] as const
type Range = (typeof RANGES)[number]

/** Where the time went: hours per day by category, and a per-category breakdown (?days=). */
export function ReportsPage() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const range: Range = (RANGES as readonly string[]).includes(params.get('days') ?? '') ? (params.get('days') as Range) : '30'
  const days = Number(range)
  const setRange = (v: Range) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v === '30') n.delete('days')
      else n.set('days', v)
      return n
    }, { replace: true })

  const now = useNow(60_000)
  const today = startOfDay(new Date(now))
  const from = addDays(today, -(days - 1))
  const cats = useQuery(categoriesQuery)
  const entries = useQuery(entriesQuery(from, addDays(today, 1)))
  const d = entries.data ? daily(entries.data, from, days, now) : null

  const header = (
    <PageHeader
      title={t('reports.title')}
      subtitle={t('reports.subtitle')}
      actions={<Segmented label={t('reports.range')} value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: t('reports.days', { n: r }) }))} />}
    />
  )
  if ((entries.error && !entries.data) || (cats.error && !cats.data)) {
    const err = entries.error ?? cats.error
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('reports.loadFailed')} action={<Button onClick={() => { entries.refetch(); cats.refetch() }}>{t('common.retry')}</Button>}>{err?.message}</EmptyState></Card>
      </>
    )
  }

  // the breakdown: every category with time in the range, or still active
  const rows = (cats.data ?? [])
    .filter((c) => !c.archived || (d?.totals[c.id] ?? 0) > 0)
    .map((c) => {
      const secs = d?.totals[c.id] ?? 0
      const goal = c.daily_goal_minutes * 60
      const hit = goal > 0 && d ? d.perDay.filter((x) => (x[c.id] ?? 0) >= goal).length : 0
      return { c, secs, goal, hit }
    })
    .sort((a, b) => b.secs - a.secs)
  const top = rows[0]?.secs ? rows[0] : undefined
  const activeDays = d ? d.perDay.filter((x) => Object.keys(x).length).length : 0
  const goalCells = d ? rows.filter((r) => r.goal > 0 && !r.c.archived) : []
  const goalHit = goalCells.reduce((a, r) => a + r.hit, 0)
  const goalPct = goalCells.length ? Math.round((goalHit / (goalCells.length * days)) * 100) : null

  return (
    <>
      {header}
      <div className="tm-kpis four">
        {d && cats.data ? (
          <>
            <Kpi icon={Clock} label={t('reports.total')} value={fmtDuration(d.total)} hint={t('reports.totalHint', { n: days })} />
            <Kpi icon={CalendarDays} label={t('reports.avg')} value={fmtDuration(d.total / days)} hint={t('reports.activeDays', { n: activeDays, total: days })} />
            <Kpi icon={Trophy} label={t('reports.top')} value={<span className="tm-kpi-name">{top ? top.c.name : '—'}</span>} hint={top ? t('reports.topHint', { d: fmtDuration(top.secs), p: nf.format(Math.round((top.secs / d.total) * 100)) }) : undefined} />
            <Kpi icon={Target} label={t('reports.goals')} value={goalPct === null ? '—' : `${goalPct}%`} hint={goalPct === null ? t('kpi.noGoals') : t('reports.goalsHint')} />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <KpiSkeleton key={i} />)
        )}
      </div>

      <Card className="mb-4">
        <CardHeader title={t('reports.chartTitle')} subtitle={t('reports.chartSubtitle', { n: days })} />
        <div className="pt-3 pb-2">
          {d && cats.data ? <DayChart data={d} categories={cats.data} /> : <div className="h-[300px] px-5"><Skeleton className="h-full!" /></div>}
        </div>
      </Card>

      <Card>
        <CardHeader title={t('reports.byCategory')} subtitle={t('reports.byCategorySub', { n: days })} />
        {!d || !cats.data ? (
          <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>
        ) : (
          <div className="table-wrap">
            <table className="t tm-table">
              <thead>
                <tr>
                  <th>{t('reports.colCategory')}</th>
                  <th className="num">{t('reports.colTotal')}</th>
                  <th className="tm-share-col">{t('reports.colShare')}</th>
                  <th className="num">{t('reports.colAvg')}</th>
                  <th className="num">{t('reports.colGoal')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ c, secs, goal, hit }) => {
                  const pct = d.total ? (secs / d.total) * 100 : 0
                  return (
                    <tr key={c.id} style={{ '--c': personColor(c.color) } as CSSProperties}>
                      <td>
                        <span className="tm-cat-cell">
                          <CategoryIcon category={c} size={28} />
                          <span>
                            {c.name}
                            {c.archived && <span className="tm-archived-tag">{t('cat.archivedShort')}</span>}
                          </span>
                        </span>
                      </td>
                      <td className="num"><b>{fmtDuration(secs)}</b></td>
                      <td className="tm-share-col">
                        <span className="tm-share"><i style={{ width: `${pct}%` }} /></span>
                        <span className="tm-share-pct">{nf.format(Math.round(pct))}%</span>
                      </td>
                      <td className="num">{fmtDuration(secs / days)}</td>
                      <td className="num">{goal > 0 ? t('reports.goalDays', { n: hit, total: days, g: fmtDuration(goal) }) : <span className="muted">—</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarCheck, ChevronLeft, ChevronRight, Plus, Settings2, Target, Timer } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { toISODate } from '@/core/lib/format'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { categoriesQuery, entriesQuery, timerQuery } from '@/modules/time/api'
import { EntryForm } from '@/modules/time/components/EntryForm'
import { CategoryTiles, DayLog, TimerCard } from '@/modules/time/components/Tracker'
import { useT } from '@/modules/time/i18n'
import { addDays, daily, fmtDay, fmtDuration, parseDay, startOfDay, startOfWeek, useNow } from '@/modules/time/lib/time'

/**
 * The tracker: the running timer, a tile per category to start/switch, today's
 * numbers, and a day-by-day log (?date=YYYY-MM-DD) with manual entries (?new=1).
 */
export function TrackerPage() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useSearchFlag('new')
  const now = useNow(60_000)
  const today = startOfDay(new Date(now))
  const todayKey = toISODate(today)
  const qDate = params.get('date') ?? ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(qDate) && qDate <= todayKey ? qDate : todayKey
  const setDay = (d: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (d === todayKey) n.delete('date')
      else n.set('date', d)
      return n
    }, { replace: true })

  // this week (Monday → today) for the tiles and numbers; the chosen day for the log
  const weekStart = startOfWeek(today)
  const weekDays = Math.round((today.getTime() - weekStart.getTime()) / 86_400_000) + 1
  const cats = useQuery(categoriesQuery)
  const timer = useQuery(timerQuery)
  const week = useQuery(entriesQuery(weekStart, addDays(today, 1)))
  const dayStart = parseDay(day)
  const dayEntries = useQuery(entriesQuery(dayStart, addDays(dayStart, 1)))

  const running = timer.data?.running ?? null
  const active = (cats.data ?? []).filter((c) => !c.archived)
  const runningCat = running ? cats.data?.find((c) => c.id === running.category_id) : undefined

  const w = week.data ? daily(week.data, weekStart, weekDays, now) : null
  const todayTotals = w?.perDay[weekDays - 1] ?? {}
  const todaySecs = Object.values(todayTotals).reduce((a, v) => a + v, 0)
  // the tiles tick the running entry themselves: give them today's finished time only
  const done = week.data ? daily(week.data.filter((e) => e.ended_at), today, 1, now).perDay[0] : {}
  const withGoal = active.filter((c) => c.daily_goal_minutes > 0)
  const met = withGoal.filter((c) => (todayTotals[c.id] ?? 0) >= c.daily_goal_minutes * 60).length
  const daySecs = dayEntries.data ? daily(dayEntries.data, dayStart, 1, now).total : 0

  const header = (
    <PageHeader
      title={t('tracker.title')}
      subtitle={t('tracker.subtitle')}
      actions={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={15} /> {t('tracker.addTime')}</Button>}
    />
  )

  if (cats.error && !cats.data) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('tracker.loadFailed')} action={<Button onClick={() => cats.refetch()}>{t('common.retry')}</Button>}>{cats.error.message}</EmptyState></Card>
      </>
    )
  }

  return (
    <>
      {header}
      {cats.data && timer.data ? (
        <TimerCard running={running} category={runningCat} todaySecs={todaySecs} />
      ) : (
        <div className="card tm-timer idle"><Skeleton className="h-12! w-full" /></div>
      )}

      <div className="tm-kpis">
        {w && cats.data ? (
          <>
            <Kpi icon={Timer} label={t('kpi.today')} value={fmtDuration(todaySecs)} hint={t('kpi.todayHint', { count: Object.keys(todayTotals).length })} />
            <Kpi icon={CalendarCheck} label={t('kpi.week')} value={fmtDuration(w.total)} hint={t('kpi.weekHint', { d: fmtDuration(w.total / weekDays) })} />
            <Kpi icon={Target} label={t('kpi.goals')} value={withGoal.length ? `${met} / ${withGoal.length}` : '—'} hint={withGoal.length ? t('kpi.goalsHint') : t('kpi.noGoals')} />
          </>
        ) : (
          <>
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
          </>
        )}
      </div>

      <Card className="mb-4">
        <CardHeader
          title={t('tiles.title')}
          subtitle={t('tiles.subtitle')}
          action={<LinkButton to="/time/categories" size="sm" variant="ghost"><Settings2 size={14} /> {t('tiles.manage')}</LinkButton>}
        />
        <div className="card-body">
          {!cats.data || !w ? (
            <div className="tm-tiles">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[118px]!" />)}</div>
          ) : active.length ? (
            <CategoryTiles categories={active} done={done} running={running} dayStart={today.getTime()} />
          ) : (
            <EmptyState icon={Settings2} title={t('tiles.none')} action={<LinkButton variant="primary" to="/time/categories?new=1"><Plus size={15} /> {t('cats.add')}</LinkButton>}>
              {t('tiles.noneBody')}
            </EmptyState>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title={day === todayKey ? t('log.today') : fmtDay(dayStart, { weekday: 'long', month: 'long', day: 'numeric' })}
          subtitle={t('log.subtitle', { d: fmtDuration(daySecs) })}
          action={
            <div className="tm-daynav">
              <Button variant="ghost" size="sm" icon aria-label={t('log.prev')} title={t('log.prev')} onClick={() => setDay(toISODate(addDays(dayStart, -1)))}><ChevronLeft size={16} /></Button>
              <input className="input tm-daypick" type="date" aria-label={t('log.pick')} max={todayKey} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
              <Button variant="ghost" size="sm" icon aria-label={t('log.next')} title={t('log.next')} disabled={day >= todayKey} onClick={() => setDay(toISODate(addDays(dayStart, 1)))}><ChevronRight size={16} /></Button>
              {day !== todayKey && <Button size="sm" onClick={() => setDay(todayKey)}>{t('log.goToday')}</Button>}
            </div>
          }
        />
        {dayEntries.data && cats.data ? (
          <DayLog entries={dayEntries.data} categories={cats.data} day={day} />
        ) : (
          <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>
        )}
      </Card>

      {adding && <EntryForm day={day} onClose={() => setAdding(false)} />}
    </>
  )
}

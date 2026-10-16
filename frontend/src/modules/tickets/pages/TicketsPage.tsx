import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowDownToLine, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { toISODate } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { summaryQuery, ticketsQuery, useCarryOver, useSaveTicket } from '@/modules/tickets/api'
import { Board } from '@/modules/tickets/components/Board'
import { PeriodCards } from '@/modules/tickets/components/PeriodCards'
import { TicketForm } from '@/modules/tickets/components/TicketForm'
import { useT } from '@/modules/tickets/i18n'
import { PERIODS, PRIORITIES, isPeriod, parseDay, periodLabel, periodRange, shift, startISO, todayISO } from '@/modules/tickets/lib/period'
import type { Period, Priority } from '@/modules/tickets/types'

/**
 * Tickets per period: the four current periods at a glance, then one period's
 * board (?period=day|week|month|year&date=YYYY-MM-DD), quick add, carry-over
 * of last period's unfinished tickets, and the full form (?new=1).
 */
export function TicketsPage() {
  const t = useT()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useSearchFlag('new')
  const today = todayISO()
  const period: Period = isPeriod(params.get('period')) ? (params.get('period') as Period) : 'day'
  const qDate = params.get('date') ?? ''
  const start = startISO(period, /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : today)
  const current = startISO(period, today)

  const go = (p: Period, s?: string) =>
    setParams((prev) => {
      const n = new URLSearchParams(prev)
      if (p === 'day') n.delete('period')
      else n.set('period', p)
      if (!s || s === startISO(p, today)) n.delete('date')
      else n.set('date', s)
      return n
    }, { replace: true })

  const summary = useQuery(summaryQuery(today))
  const list = useQuery(ticketsQuery(period, start))
  const prevList = useQuery(ticketsQuery(period, toISODate(shift(period, parseDay(start), -1))))
  const carry = useCarryOver()
  const save = useSaveTicket()
  const [quick, setQuick] = useState('')
  const [quickPrio, setQuickPrio] = useState<Priority>('medium')

  const tickets = list.data?.tickets ?? []
  const done = tickets.filter((x) => x.status === 'done').length
  const pct = tickets.length ? Math.round((done / tickets.length) * 100) : 0
  const prevOpen = (prevList.data?.tickets ?? []).filter((x) => x.status !== 'done').length

  const addQuick = (e: FormEvent) => {
    e.preventDefault()
    const title = quick.trim()
    if (!title) return
    save.mutate(
      { period, period_start: start, title, notes: '', status: 'todo', priority: quickPrio, tag: '' },
      { onSuccess: () => setQuick(''), onError: (err) => toast(err.message, 'err') },
    )
  }

  const header = (
    <PageHeader
      title={t('page.title')}
      subtitle={t('page.subtitle')}
      actions={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={15} /> {t('page.new')}</Button>}
    />
  )

  if (list.error && !list.data) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('page.loadFailed')} action={<Button onClick={() => list.refetch()}>{t('common.retry')}</Button>}>{list.error.message}</EmptyState></Card>
      </>
    )
  }

  return (
    <>
      {header}
      {summary.data ? (
        <PeriodCards summary={summary.data} active={start === current ? period : null} onPick={(p) => go(p)} />
      ) : (
        <div className="tk-periods">{PERIODS.map((p) => <Skeleton key={p} className="h-[84px]!" />)}</div>
      )}

      <Card>
        <div className="tk-bar">
          <Segmented<Period> label={t('page.period')} value={period} onChange={(p) => go(p)} options={PERIODS.map((p) => ({ value: p, label: t(`period.${p}`) }))} />
          <div className="tk-nav">
            {/* back to the current period, left of the arrows so they never shift */}
            {start !== current && <Button size="sm" className="tk-nav-today" onClick={() => go(period)}>{t(`current.${period}`)}</Button>}
            <Button variant="ghost" size="sm" icon aria-label={t('nav.prev')} title={t('nav.prev')} onClick={() => go(period, toISODate(shift(period, parseDay(start), -1)))}><ChevronLeft size={16} /></Button>
            <span className="tk-nav-label" title={periodRange(period, start)}>{periodLabel(period, start)}</span>
            <Button variant="ghost" size="sm" icon aria-label={t('nav.next')} title={t('nav.next')} onClick={() => go(period, toISODate(shift(period, parseDay(start), 1)))}><ChevronRight size={16} /></Button>
          </div>
        </div>

        <div className="tk-progress">
          <span className="tk-progress-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
          <span className="tk-progress-text">{tickets.length ? t('page.progress', { done, total: tickets.length, pct }) : t('page.noTickets')}</span>
        </div>

        {prevOpen > 0 && (
          <div className="tk-carry">
            <span>{t('carry.text', { count: prevOpen, when: periodLabel(period, toISODate(shift(period, parseDay(start), -1))) })}</span>
            <Button
              size="sm"
              loading={carry.isPending}
              onClick={() =>
                carry.mutate({ period, start }, { onSuccess: (r) => toast(t('carry.done', { count: r.moved })), onError: (e) => toast(e.message, 'err') })
              }
            >
              <ArrowDownToLine size={14} /> {t('carry.action')}
            </Button>
          </div>
        )}

        <form className="tk-quick" onSubmit={addQuick}>
          <input
            className="input"
            maxLength={200}
            aria-label={t('quick.label')}
            placeholder={t(`quick.ph.${period}`)}
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
          />
          <select className="select tk-quick-prio" aria-label={t('form.priority')} value={quickPrio} onChange={(e) => setQuickPrio(e.target.value as Priority)}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
          </select>
          <Button type="submit" variant="primary" disabled={!quick.trim()} loading={save.isPending}><Plus size={15} /> {t('common.add')}</Button>
        </form>

        {list.data ? <Board tickets={tickets} /> : <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>}
      </Card>

      {adding && <TicketForm period={period} start={start === current ? today : start} onClose={() => setAdding(false)} />}
    </>
  )
}

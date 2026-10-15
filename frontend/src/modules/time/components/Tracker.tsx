import { Check, Clock, Pause, Pencil, Play, Square, Trash2 } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useCan } from '@/core/auth/useAuth'
import { cn } from '@/core/lib/cn'
import { personColor } from '@/core/lib/palette'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { useDeleteEntry, useStartTimer, useStopTimer } from '@/modules/time/api'
import { CategoryIcon, GoalBar } from '@/modules/time/components/bits'
import { EntryForm } from '@/modules/time/components/EntryForm'
import { useT } from '@/modules/time/i18n'
import { fmtClock, fmtDuration, fmtTime, useNow } from '@/modules/time/lib/time'
import { P } from '@/modules/time/permissions'
import type { Category, Entry } from '@/modules/time/types'

/** The running timer — or a nudge to start one. */
export function TimerCard({ running, category, todaySecs }: { running: Entry | null; category?: Category; todaySecs: number }) {
  const t = useT()
  const toast = useToast()
  const stop = useStopTimer()
  const now = useNow(1000, !!running)
  const [editing, setEditing] = useState(false)

  if (!running || !category) {
    return (
      <div className="card tm-timer idle">
        <span className="tm-timer-face"><Pause size={22} /></span>
        <div className="tm-timer-body">
          <span className="tm-timer-label">{t('timer.idle')}</span>
          <b className="tm-timer-name">{t('timer.idleHint')}</b>
          <span className="tm-timer-meta">{t('timer.today', { d: fmtDuration(todaySecs) })}</span>
        </div>
      </div>
    )
  }
  const secs = (now - Date.parse(running.started_at)) / 1000
  return (
    <div className="card tm-timer on" style={{ '--c': personColor(category.color) } as CSSProperties}>
      <CategoryIcon category={category} size={52} className="tm-timer-ico" />
      <div className="tm-timer-body">
        <span className="tm-timer-label"><i className="tm-live" aria-hidden="true" /> {t('timer.running')}</span>
        <b className="tm-timer-name">{category.name}</b>
        <span className="tm-timer-meta">
          {t('timer.since', { time: fmtTime(running.started_at) })}
          {running.note && <> · {running.note}</>}
        </span>
      </div>
      <div className="tm-timer-clock" role="timer" aria-live="off">{fmtClock(secs)}</div>
      <div className="tm-timer-actions">
        <Button variant="ghost" icon aria-label={t('timer.edit')} title={t('timer.edit')} onClick={() => setEditing(true)}><Pencil size={16} /></Button>
        <Button
          variant="primary"
          loading={stop.isPending}
          onClick={() =>
            stop.mutate(undefined, {
              onSuccess: (r) => r.stopped && toast(t('timer.stopped', { name: category.name, d: fmtDuration((Date.parse(r.stopped.ended_at!) - Date.parse(r.stopped.started_at)) / 1000) })),
              onError: (err) => toast(err.message, 'err'),
            })
          }
        >
          <Square size={14} fill="currentColor" /> {t('timer.stop')}
        </Button>
      </div>
      {editing && <EntryForm entry={running} onClose={() => setEditing(false)} />}
    </div>
  )
}

/**
 * One tile per active category: today's time and the daily goal. Clicking a
 * tile starts its timer (switching from the running one) or stops it.
 */
export function CategoryTiles({ categories, done, running, dayStart }: {
  categories: Category[]
  /** today's seconds per category from finished entries */
  done: Record<string, number>
  running: Entry | null
  /** local midnight today (ms) — the running timer counts from here at the earliest */
  dayStart: number
}) {
  const t = useT()
  const toast = useToast()
  const start = useStartTimer()
  const stop = useStopTimer()
  const live = !!running
  const now = useNow(1000, live)
  const busy = start.isPending || stop.isPending

  const runningSecs = running ? Math.max(0, (now - Math.max(Date.parse(running.started_at), dayStart)) / 1000) : 0
  const onError = (err: Error) => toast(err.message, 'err')

  return (
    <div className="tm-tiles">
      {categories.map((c) => {
        const isOn = running?.category_id === c.id
        const secs = (done[c.id] ?? 0) + (isOn ? runningSecs : 0)
        const goal = c.daily_goal_minutes * 60
        const met = goal > 0 && secs >= goal
        return (
          <button
            key={c.id}
            type="button"
            className={cn('tm-tile', isOn && 'on', met && 'met')}
            style={{ '--c': personColor(c.color) } as CSSProperties}
            disabled={busy}
            aria-pressed={isOn}
            onClick={() =>
              isOn
                ? stop.mutate(undefined, { onError })
                : start.mutate({ category_id: c.id }, { onSuccess: () => toast(t('timer.started', { name: c.name })), onError })
            }
          >
            <span className="tm-tile-top">
              <CategoryIcon category={c} />
              <span className="tm-tile-play" aria-hidden="true">{isOn ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}</span>
            </span>
            <span className="tm-tile-name">{c.name}</span>
            <span className="tm-tile-time">
              <b>{isOn ? fmtClock(secs) : fmtDuration(secs)}</b>
              {goal > 0 && <span> / {fmtDuration(goal)}</span>}
              {met && <Check size={14} className="tm-tile-met" aria-label={t('tile.goalMet')} />}
            </span>
            {goal > 0 ? <GoalBar value={secs} goal={goal} color={c.color} /> : <span className="tm-goal none" aria-hidden="true" />}
            <span className="sr-only">{isOn ? t('tile.stop') : t('tile.start')}</span>
          </button>
        )
      })}
    </div>
  )
}

/** The entries of one day, newest first, with edit and delete. */
export function DayLog({ entries, categories, day }: { entries: Entry[]; categories: Category[]; day: string }) {
  const t = useT()
  const toast = useToast()
  const can = useCan()
  const del = useDeleteEntry()
  const now = useNow(30_000, entries.some((e) => !e.ended_at))
  const [editing, setEditing] = useState<Entry | null>(null)
  const [deleting, setDeleting] = useState<Entry | null>(null)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const rows = [...entries].sort((a, b) => b.started_at.localeCompare(a.started_at))

  if (!rows.length) {
    return <EmptyState icon={Clock} title={t('log.empty')} className="py-10!">{t('log.emptyBody')}</EmptyState>
  }
  return (
    <>
      <ul className="tm-log">
        {rows.map((e) => {
          const c = byId.get(e.category_id)
          const secs = ((e.ended_at ? Date.parse(e.ended_at) : now) - Date.parse(e.started_at)) / 1000
          return (
            <li key={e.id} style={{ '--c': personColor(c?.color) } as CSSProperties}>
              {c && <CategoryIcon category={c} size={30} />}
              <span className="tm-log-main">
                <b>{c?.name ?? '—'}</b>
                <span>
                  {fmtTime(e.started_at)} – {e.ended_at ? fmtTime(e.ended_at) : <span className="tm-log-live">{t('log.now')}</span>}
                  {e.note && <> · {e.note}</>}
                </span>
              </span>
              <span className="tm-log-dur">{fmtDuration(secs)}</span>
              {can(P.Track) && (
                <span className="tm-log-actions">
                  <Button variant="ghost" size="sm" icon aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setEditing(e)}><Pencil size={14} /></Button>
                  <Button variant="ghost" size="sm" icon aria-label={t('common.delete')} title={t('common.delete')} onClick={() => setDeleting(e)}><Trash2 size={14} /></Button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {editing && <EntryForm entry={editing} day={day} onClose={() => setEditing(null)} />}
      {deleting && (
        <Modal
          title={t('log.deleteTitle')}
          description={t('log.deleteDesc', { name: byId.get(deleting.category_id)?.name ?? '—', time: fmtTime(deleting.started_at) })}
          confirmLabel={t('common.delete')}
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await del.mutateAsync(deleting.id)
            toast(t('log.deleted'))
          }}
        />
      )}
    </>
  )
}

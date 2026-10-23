import { localizeServerError } from '@/core/i18n/serverErrors'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarPlus, ChevronLeft, ChevronRight, Globe, Info } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { cn } from '@/core/lib/cn'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { useToast } from '@/core/toast/useToast'
import { configQuery, connectionsQuery, scheduleQuery, useSaveInterview } from '@/modules/calls/api'
import { AgendaView } from '@/modules/calls/components/AgendaView'
import { EventDrawer } from '@/modules/calls/components/EventDrawer'
import { InterviewForm } from '@/modules/calls/components/InterviewForm'
import { MonthView } from '@/modules/calls/components/MonthView'
import { TimeGrid } from '@/modules/calls/components/TimeGrid'
import { TimeZoneDialog } from '@/modules/calls/components/TimeZoneDialog'
import { YearView } from '@/modules/calls/components/YearView'
import { personColor } from '@/modules/calls/lib/people'
import { addDaysC, addMonthsC, civilOf, fmtC, keyC, parseC, startOfWeekC, tzAbbr, zoned, type Civil } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { P } from '@/modules/calls/permissions'
import type { Interview, ScheduleEvent } from '@/modules/calls/types'
import { useT } from '@/modules/calls/i18n'
import { intlLocale } from '@/core/i18n/locale'
import { imageUrl } from '@/core/lib/images'

type View = 'day' | 'week' | 'month' | 'year' | 'agenda'
const VIEWS: View[] = ['day', 'week', 'month', 'year', 'agenda']

/** The civil days a view covers: [from, to). */
function viewRange(view: View, anchor: Civil): [Civil, Civil] {
  switch (view) {
    case 'day':
      return [anchor, addDaysC(anchor, 1)]
    case 'month': {
      const start = startOfWeekC({ ...anchor, d: 1 })
      return [start, addDaysC(start, 42)]
    }
    case 'year':
      return [{ y: anchor.y, m: 1, d: 1 }, { y: anchor.y + 1, m: 1, d: 1 }]
    default: {
      const start = startOfWeekC(anchor)
      return [start, addDaysC(start, 7)]
    }
  }
}

function step(view: View, anchor: Civil, dir: 1 | -1): Civil {
  switch (view) {
    case 'day':
      return addDaysC(anchor, dir)
    case 'month':
      return addMonthsC(anchor, dir)
    case 'year':
      return addMonthsC(anchor, 12 * dir)
    default:
      return addDaysC(anchor, 7 * dir)
  }
}

function rangeLabel(view: View, anchor: Civil, from: Civil, to: Civil) {
  switch (view) {
    case 'day':
      return fmtC(anchor, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    case 'month':
      return fmtC(anchor, { month: 'long', year: 'numeric' })
    case 'year':
      return String(anchor.y)
    default: {
      // "Oct 5 – 11, 2026" / "2026年10月5日至11日"
      const last = addDaysC(to, -1)
      const utc = (c: Civil) => new Date(Date.UTC(c.y, c.m - 1, c.d, 12))
      return new Intl.DateTimeFormat(intlLocale(), { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).formatRange(utc(from), utc(last))
    }
  }
}

export function SchedulePage() {
  const t = useT()
  const can = useCan()
  const zones = useTzSettings()
  const tz = zones.primary
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useSearchFlag('new')
  const [selected, setSelected] = useState<ScheduleEvent | null>(null)
  const [editing, setEditing] = useState<Interview | null>(null)
  const [slot, setSlot] = useState<{ start: Date; end?: Date } | null>(null)
  const save = useSaveInterview()
  const toast = useToast()
  // an interview dragged to a new time, or its end pulled: save right away
  const moveInterview = (ev: ScheduleEvent, start: Date, end: Date) => {
    if (!ev.interview_id) return
    save.mutate(
      { id: ev.interview_id, starts_at: start.toISOString(), ends_at: end.toISOString() },
      {
        onSuccess: () => toast(t('sched.moved')),
        onError: (e) => toast(localizeServerError(e.message), 'err'),
      },
    )
  }
  const [tzOpen, setTzOpen] = useState(false)
  const [defaultView] = useState<View>(() => (window.innerWidth < 860 ? 'agenda' : 'week'))
  const [now] = useState(() => new Date())

  const today = civilOf(now, tz)
  const anchor = parseC(params.get('date')) ?? today
  const view = VIEWS.some((v) => v === params.get('view')) ? (params.get('view') as View) : defaultView
  const [from, to] = viewRange(view, anchor)

  const config = useQuery(configQuery)
  const people = useQuery({ ...connectionsQuery, select: (cs) => cs.filter((c) => c.calendar) })
  const hidden = (params.get('hide') ?? '').split(',').filter(Boolean)
  const shown = (people.data ?? []).filter((p) => !hidden.includes(p.id)).map((p) => p.id)
  const schedule = useQuery({
    ...scheduleQuery(zoned(from, 0, 0, tz), zoned(to, 0, 0, tz), hidden.length ? shown : []),
    enabled: !!people.data,
  })

  const update = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      return next
    }, { replace: true })
  const goto = (c: Civil, v?: View) => update({ date: keyC(c) === keyC(today) ? null : keyC(c), ...(v ? { view: v } : {}) })
  const togglePerson = (id: string) => {
    const next = hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id]
    update({ hide: next.join(',') || null })
  }

  const canManage = can(P.Manage)
  const errors = schedule.data?.errors ?? []
  const events = schedule.data?.events ?? []
  const days = Array.from({ length: view === 'day' ? 1 : 7 }, (_, i) => addDaysC(from, i))

  return (
    <>
      <PageHeader
        title={t('nav.schedule')}
        subtitle={t('sched.subtitle')}
        actions={canManage && <Button variant="primary" onClick={() => setCreating(true)}><CalendarPlus size={15} /> {t('common.newInterview')}</Button>}
      />

      <Card>
        <div className="sched-bar">
          <Button size="sm" onClick={() => update({ date: null })}>{t('sched.today')}</Button>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" icon aria-label={t('sched.prev')} onClick={() => goto(step(view, anchor, -1))}><ChevronLeft size={16} /></Button>
            <Button size="sm" variant="ghost" icon aria-label={t('sched.next')} onClick={() => goto(step(view, anchor, 1))}><ChevronRight size={16} /></Button>
          </div>
          <span className="range">{rangeLabel(view, anchor, from, to)}</span>
          {schedule.isFetching && <span className="spinner h-4! w-4! text-muted" />}
          <span className="flex-1" />
          <Button size="sm" onClick={() => setTzOpen(true)} title={t('sched.tzTitle', { tz })}>
            <Globe size={15} /> {tzAbbr(tz, now)}{zones.extra.length > 0 && <span className="text-muted">+{zones.extra.length}</span>}
          </Button>
          <Segmented label={t('sched.view')} value={view} onChange={(v) => update({ view: v })} options={VIEWS.map((v) => ({ value: v, label: t(`view.${v}`) }))} />
        </div>

        {/* people on the left (show / hide each calendar), the calendar on the right */}
        <div className={cn('sched-layout', !people.data?.length && 'no-side')}>
          {!!people.data?.length && (
            <aside className="sched-side" role="group" aria-label={t('sched.showCalendars')}>
              <div className="sched-side-title">{t('nav.calendars')}</div>
              {people.data.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={cn('sched-person', p.status === 'error' && 'error')}
                  aria-pressed={!hidden.includes(p.id)}
                  title={p.status === 'error' ? localizeServerError(p.last_error) : p.email}
                  onClick={() => togglePerson(p.id)}
                  style={{ '--c': personColor(p.color) } as CSSProperties}
                >
                  {p.photo_id ? <img className="sp-photo" src={imageUrl(p.photo_id)} alt="" loading="lazy" /> : <span className="pdot" />}
                  <span className="sp-txt">
                    <b>{p.person_name}</b>
                    {p.email && <span>{p.email}</span>}
                  </span>
                  {p.status === 'error' && <AlertTriangle size={13} className="sp-err" />}
                </button>
              ))}
            </aside>
          )}
          <div className="sched-main">
          {errors.length > 0 && (
            <div className="sync-warn">
              <AlertTriangle size={15} />
              <span>
                {t('sched.loadErr', { people: errors.map((e) => e.person).join(', ') })}{' '}
                {can(P.Connections) && <Link to="/calls/calendars">{t('common.reconnect')}</Link>}
              </span>
            </div>
          )}
          {config.data && !(config.data.providers?.google ?? config.data.google_configured) && !config.data.providers?.microsoft && (
            <div className="sync-warn text-text-2! bg-surface-2!">
              <Info size={15} />
              <span>
                {t('sched.noProvider')}{' '}
                {can(P.Settings) ? <Link to="/calls/integrations">{t('sched.setUp')}</Link> : can(P.Connections) && <Link to="/calls/calendars">{t('sched.setUp')}</Link>}
              </span>
            </div>
          )}

          {(view === 'day' || view === 'week') && (
            <TimeGrid
              days={days}
              zones={zones}
              events={events}
              onSelect={setSelected}
              onSlot={canManage ? (start, end) => setSlot({ start, end }) : undefined}
              onChange={canManage ? moveInterview : undefined}
            />
          )}
          {view === 'month' && (
            <MonthView
              month={anchor}
              tz={tz}
              events={events}
              onSelect={setSelected}
              onDay={(d) => goto(d, 'day')}
              onSlot={canManage ? (d) => setSlot({ start: zoned(d, 9, 0, tz) }) : undefined}
            />
          )}
          {view === 'year' && <YearView year={anchor.y} tz={tz} events={events} onDay={(d) => goto(d, 'day')} />}
          {view === 'agenda' && <AgendaView days={days} tz={tz} events={events} onSelect={setSelected} />}
          </div>
        </div>
      </Card>

      {tzOpen && <TimeZoneDialog onClose={() => setTzOpen(false)} />}
      {selected && (
        <EventDrawer
          event={selected}
          onClose={() => setSelected(null)}
          onEdit={(iv) => {
            setSelected(null)
            setEditing(iv)
          }}
        />
      )}
      {(creating || slot) && (
        <InterviewForm
          at={slot?.start}
          until={slot?.end}
          onClose={() => {
            setCreating(false)
            setSlot(null)
          }}
        />
      )}
      {editing && <InterviewForm key={editing.id} interview={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

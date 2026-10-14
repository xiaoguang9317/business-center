import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarPlus, PhoneCall, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { interviewsQuery, type InterviewFilters } from '@/modules/calls/api'
import { InterviewStatusPill, PersonName } from '@/modules/calls/components/bits'
import { STATUSES, statusLabel } from '@/modules/calls/lib/status'
import { useT } from '@/modules/calls/i18n'
import { InterviewForm } from '@/modules/calls/components/InterviewForm'
import { fromNow } from '@/modules/calls/lib/dates'
import { fmtIn, timeIn, tzAbbr } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { P } from '@/modules/calls/permissions'
import type { Interview } from '@/modules/calls/types'

type When = 'upcoming' | 'past' | 'all'

export function InterviewsPage() {
  const t = useT()
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useSearchFlag('new')
  const [editing, setEditing] = useState<Interview | null>(null)
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [now] = useState(() => new Date())
  const tz = useTzSettings().primary

  const when = (params.get('when') as When) || 'upcoming'
  const status = params.get('status') ?? ''
  const set = (k: string, v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set(k, v)
      else n.delete(k)
      return n
    }, { replace: true })

  const filters: InterviewFilters = useMemo(() => {
    const f: InterviewFilters = { status: status || undefined, q: params.get('q') || undefined }
    if (when === 'upcoming') f.from = now.toISOString()
    if (when === 'past') f.to = now.toISOString()
    return f
  }, [when, status, params, now])
  const list = useQuery(interviewsQuery(filters))
  // past interviews read best newest-first
  const rows = when === 'past' ? [...(list.data ?? [])].reverse() : list.data

  return (
    <>
      <PageHeader
        title={t('nav.interviews')}
        subtitle={t('iv.subtitle')}
        actions={can(P.Manage) && <Button variant="primary" onClick={() => setCreating(true)}><CalendarPlus size={15} /> {t('common.newInterview')}</Button>}
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input
              id="search"
              className="input"
              type="search"
              placeholder={t('iv.searchPh')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && set('q', search.trim())}
              onBlur={() => set('q', search.trim())}
            />
          </div>
          <Segmented label={t('iv.when')} value={when} onChange={(v) => set('when', v === 'upcoming' ? '' : v)} options={[{ value: 'upcoming', label: t('iv.upcoming') }, { value: 'past', label: t('iv.past') }, { value: 'all', label: t('common.all') }]} />
          <select className="select" aria-label={t('common.status')} value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">{t('iv.anyStatus')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        </div>

        {list.error && !list.data ? (
          <EmptyState icon={AlertTriangle} title={t('iv.loadFailed')} action={<Button onClick={() => list.refetch()}>{t('common.retry')}</Button>}>{list.error.message}</EmptyState>
        ) : !rows ? (
          <div className="p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
        ) : !rows.length ? (
          <EmptyState
            icon={PhoneCall}
            title={when === 'upcoming' ? t('iv.noUpcoming') : t('iv.noneFound')}
            action={can(P.Manage) && <Button variant="primary" onClick={() => setCreating(true)}><CalendarPlus size={15} /> {t('iv.scheduleOne')}</Button>}
          >
            {when === 'upcoming' ? t('iv.emptyUpcoming') : t('iv.tryFilter')}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr><th>{t('iv.when')} <span className="font-normal normal-case tracking-normal">({tzAbbr(tz, now)})</span></th><th>{t('common.candidate')}</th><th>{t('common.interviewer')}</th><th>{t('common.location')}</th><th>{t('common.status')}</th></tr>
              </thead>
              <tbody>
                {rows.map((iv) => {
                  const start = new Date(iv.starts_at)
                  return (
                    <tr key={iv.id} tabIndex={0} onClick={() => can(P.Manage) && setEditing(iv)} onKeyDown={(e) => e.key === 'Enter' && can(P.Manage) && setEditing(iv)} className={can(P.Manage) ? undefined : 'cursor-default!'}>
                      <td>
                        <div className="font-medium">{fmtIn(start, tz, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                        <div className="sub">{timeIn(start, tz)} – {timeIn(new Date(iv.ends_at), tz)}{iv.status === 'scheduled' && start > now ? ` · ${fromNow(start, now)}` : ''}</div>
                      </td>
                      <td>
                        <div>{iv.candidate_name}</div>
                        {iv.candidate_email && <div className="sub">{iv.candidate_email}</div>}
                      </td>
                      <td><PersonName name={iv.interviewer_name} color={iv.color} /></td>
                      <td className="max-w-[220px] truncate">{iv.location || <span className="muted">—</span>}</td>
                      <td><InterviewStatusPill status={iv.status} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && <InterviewForm onClose={() => setCreating(false)} />}
      {editing && <InterviewForm key={editing.id} interview={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

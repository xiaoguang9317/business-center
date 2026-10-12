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
import { STATUS_LABELS } from '@/modules/calls/lib/status'
import { InterviewForm } from '@/modules/calls/components/InterviewForm'
import { fromNow } from '@/modules/calls/lib/dates'
import { fmtIn, timeIn, tzAbbr } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { P } from '@/modules/calls/permissions'
import type { Interview, InterviewStatus } from '@/modules/calls/types'

type When = 'upcoming' | 'past' | 'all'

export function InterviewsPage() {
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
        title="Interviews"
        subtitle="Interviews you’ve scheduled, with who runs them and how they went."
        actions={can(P.Manage) && <Button variant="primary" onClick={() => setCreating(true)}><CalendarPlus size={15} /> New interview</Button>}
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input
              id="search"
              className="input"
              type="search"
              placeholder="Search candidate, interviewer or title…   ( / )"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && set('q', search.trim())}
              onBlur={() => set('q', search.trim())}
            />
          </div>
          <Segmented label="When" value={when} onChange={(v) => set('when', v === 'upcoming' ? '' : v)} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }, { value: 'all', label: 'All' }]} />
          <select className="select" aria-label="Status" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">Any status</option>
            {(Object.keys(STATUS_LABELS) as InterviewStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>

        {list.error && !list.data ? (
          <EmptyState icon={AlertTriangle} title="Could not load interviews" action={<Button onClick={() => list.refetch()}>Retry</Button>}>{list.error.message}</EmptyState>
        ) : !rows ? (
          <div className="p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
        ) : !rows.length ? (
          <EmptyState
            icon={PhoneCall}
            title={when === 'upcoming' ? 'No upcoming interviews' : 'No interviews found'}
            action={can(P.Manage) && <Button variant="primary" onClick={() => setCreating(true)}><CalendarPlus size={15} /> Schedule one</Button>}
          >
            {when === 'upcoming' ? 'Interviews you schedule appear here and on the team schedule.' : 'Try a different filter.'}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr><th>When <span className="font-normal normal-case tracking-normal">({tzAbbr(tz, now)})</span></th><th>Candidate</th><th>Interviewer</th><th>Location</th><th>Status</th></tr>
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

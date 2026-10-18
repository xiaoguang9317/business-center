import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BriefcaseBusiness, ExternalLink, Mail, Pencil, Plus, Puzzle, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { useToast } from '@/core/toast/useToast'
import { Button, LinkButton } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { Pager } from '@/ui/Pager'
import { applicationsQuery, profilesQuery, statsQuery, useDeleteApplication, useSetStage, type ApplicationFilters } from '@/modules/jobs/api'
import { ApplicationForm } from '@/modules/jobs/components/ApplicationForm'
import { AppliedTime, ProfileName, SourceBadge, StageMeta, StagePill, StageSelect } from '@/modules/jobs/components/bits'
import { InterviewDialog, RejectDialog } from '@/modules/jobs/components/StageDialogs'
import { useT } from '@/modules/jobs/i18n'
import { STAGES, STEPS, appWhat, isStage, isStep, sourceText, stageLabel, stepLabel } from '@/modules/jobs/lib/stages'
import { P } from '@/modules/jobs/permissions'
import type { Application, SourceKind } from '@/modules/jobs/types'

const SIZES = [25, 50, 100, 200]
const DEFAULT_SIZE = 25

const senderName = (from: string) => from.replace(/<[^>]*>/, '').replace(/"/g, '').trim() || from

export function ApplicationsPage() {
  const t = useT()
  const can = useCan()
  const manage = can(P.Manage)
  const toast = useToast()
  const setStage = useSetStage()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useSearchFlag('new')
  const [editing, setEditing] = useState<Application | null>(null)
  const [removing, setRemoving] = useState<Application | null>(null)
  // choosing "Rejected" asks where; choosing "Interview" asks for the ATS score and industry
  const [rejecting, setRejecting] = useState<Application | null>(null)
  const [interviewing, setInterviewing] = useState<Application | null>(null)
  const [search, setSearch] = useState(params.get('q') ?? '')
  const profiles = useQuery(profilesQuery)
  const photoOf = useMemo(() => new Map((profiles.data ?? []).map((p) => [p.id, p.photo_id])), [profiles.data])
  const sourceStats = useQuery(statsQuery(90))

  const profile = params.get('profile') ?? ''
  const stageParam = params.get('stage')
  const stage = isStage(stageParam) ? stageParam : ''
  const rstepParam = params.get('rstep')
  const rstep = stage === 'rejected' && (isStep(rstepParam) || rstepParam === 'no_response') ? rstepParam : ''
  const source = params.get('source') ?? ''
  const q = params.get('q') ?? ''
  const page = Math.max(0, Number(params.get('page')) || 0)
  const sizeParam = Number(params.get('size'))
  const size = SIZES.includes(sizeParam) ? sizeParam : DEFAULT_SIZE

  const set = (patch: Record<string, string>) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      if (!('page' in patch)) n.delete('page')
      return n
    }, { replace: true })

  const filters: ApplicationFilters = useMemo(
    () => ({ profile: profile || undefined, stage, rstep: rstep || undefined, source: source || undefined, q: q || undefined, limit: size, offset: page * size }),
    [profile, stage, rstep, source, q, page, size],
  )
  const list = useQuery(applicationsQuery(filters))
  const rows = list.data?.items
  const total = list.data?.total ?? 0
  const filtered = !!(profile || stage || rstep || source || q || page)

  // source names from the stats (last 90 days) and the loaded rows; "Other" is one filter value
  const sources = useMemo(() => {
    const m = new Map<string, { name: string; kind: SourceKind }>()
    for (const x of sourceStats.data?.sources ?? []) if (x.name && !m.has(x.name)) m.set(x.name, { name: x.name, kind: x.kind })
    for (const a of rows ?? []) if (a.source && !m.has(a.source)) m.set(a.source, { name: a.source, kind: a.source_kind })
    if (source && !m.has(source)) m.set(source, { name: source, kind: source === 'Other' ? 'other' : 'board' })
    return [...m.values()]
  }, [sourceStats.data, rows, source])

  const changeStage = (a: Application, next: Application['stage']) => {
    if (next === 'rejected') return setRejecting(a)
    if (next === 'interview') return setInterviewing(a)
    setStage.mutate({ id: a.id, stage: next }, { onError: (e) => toast(t('apps.stageFailed', { message: e.message }), 'err') })
  }

  return (
    <>
      <PageHeader
        title={t('nav.applications')}
        subtitle={t('apps.subtitle')}
        actions={manage && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={15} /> {t('apps.add')}</Button>}
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input
              className="input"
              type="search"
              aria-label={t('apps.searchPh')}
              placeholder={t('apps.searchPh')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && set({ q: search.trim() })}
              onBlur={() => search.trim() !== q && set({ q: search.trim() })}
            />
          </div>
          <select className="select" aria-label={t('th.profile')} value={profile} onChange={(e) => set({ profile: e.target.value })}>
            <option value="">{t('apps.anyProfile')}</option>
            {profiles.data?.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
          <select
            className="select"
            aria-label={t('th.stage')}
            value={rstep ? `rejected:${rstep}` : stage}
            onChange={(e) => {
              const [s, step] = e.target.value.split(':')
              set({ stage: s, rstep: step ?? '' })
            }}
          >
            <option value="">{t('apps.anyStage')}</option>
            {STAGES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}
            <optgroup label={t('apps.rejectedAt')}>
              {STEPS.map((s) => <option key={s} value={`rejected:${s}`}>{t('apps.rejectedAtStep', { step: stepLabel(s) })}</option>)}
              <option value="rejected:no_response">{t('apps.rejectedAtStep', { step: t('auto.bucket') })}</option>
            </optgroup>
          </select>
          <select className="select" aria-label={t('th.source')} value={source} onChange={(e) => set({ source: e.target.value })}>
            <option value="">{t('apps.anySource')}</option>
            {sources.map((x) => <option key={x.name} value={x.name}>{sourceText({ name: x.name, kind: x.kind })}</option>)}
          </select>
        </div>

        {list.error && !list.data ? (
          <EmptyState icon={AlertTriangle} title={t('apps.loadFailed')} action={<Button onClick={() => list.refetch()}>{t('common.retry')}</Button>}>{list.error.message}</EmptyState>
        ) : !rows ? (
          <div className="p-4">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
        ) : !rows.length ? (
          <EmptyState
            icon={BriefcaseBusiness}
            title={filtered ? t('apps.noneFound') : t('apps.emptyTitle')}
            action={!filtered && <LinkButton variant="primary" to="/jobs/profiles"><Puzzle size={15} /> {t('apps.setupExtension')}</LinkButton>}
          >
            {filtered ? t('apps.tryFilter') : t('apps.emptyBody')}
          </EmptyState>
        ) : (
          <>
            <div className={list.isPlaceholderData ? 'table-wrap is-dim' : 'table-wrap'}>
              <table className="t jobs-apps">
                <thead>
                  <tr>
                    <th>{t('th.stage')}</th>
                    <th>{t('th.company')} · {t('th.title')}</th>
                    <th>{t('th.source')}</th>
                    <th>{t('th.profile')}</th>
                    <th>{t('th.date')}</th>
                    <th className="text-right!"><span className="sr-only">{t('th.actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => {
                    const what = appWhat(a) || t('apps.untitled')
                    const href = /^https?:\/\//i.test(a.url) ? a.url : ''
                    return (
                      <tr
                        key={a.id}
                        tabIndex={manage ? 0 : undefined}
                        className={manage ? undefined : 'cursor-default!'}
                        onClick={() => manage && setEditing(a)}
                        onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && manage && setEditing(a)}
                      >
                        <td onClick={manage ? (e) => e.stopPropagation() : undefined}>
                          {manage ? <StageSelect stage={a.stage} label={t('apps.stageAria', { what })} onChange={(s) => s !== a.stage && changeStage(a, s)} /> : <StagePill stage={a.stage} />}
                          <StageMeta application={a} />
                        </td>
                        <td className="max-w-[360px]">
                          {href ? (
                            <a className="jobs-joblink" href={href} target="_blank" rel="noopener noreferrer" title={t('apps.openJob')} onClick={(e) => e.stopPropagation()}>
                              <span className="truncate font-medium">{a.company || a.title || t('apps.untitled')}</span>
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          ) : (
                            <div className="truncate font-medium">{a.company || <span className="muted">—</span>}</div>
                          )}
                          {(!href || a.company) && <div className="sub truncate">{a.title || t('apps.untitled')}</div>}
                          {a.subject && (
                            <div className="sub jobs-mailline truncate" title={`${a.subject}${a.from ? ` — ${a.from}` : ''}`}>
                              <Mail size={12} /> {a.subject}{a.from && <> · {t('apps.fromMail', { from: senderName(a.from) })}</>}
                            </div>
                          )}
                        </td>
                        <td className="max-w-[220px]">
                          <SourceBadge source={a.source} kind={a.source_kind} tld={a.tld} />
                          {a.domain && <div className="sub truncate" title={a.domain}>{a.domain}</div>}
                        </td>
                        <td className="max-w-[180px]"><ProfileName name={a.profile_name} color={a.color} photoId={photoOf.get(a.profile_id)} /></td>
                        <td className="whitespace-nowrap"><AppliedTime application={a} /></td>
                        <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {manage && (
                            <>
                              <Button size="sm" variant="ghost" icon title={t('common.edit')} aria-label={t('apps.editAria', { what })} onClick={() => setEditing(a)}><Pencil size={15} /></Button>
                              <Button size="sm" variant="ghost" icon title={t('common.delete')} aria-label={t('apps.deleteAria', { what })} onClick={() => setRemoving(a)}><Trash2 size={15} /></Button>
                            </>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pager
              page={page + 1}
              total={total}
              size={size}
              sizes={SIZES}
              onPage={(p) => {
                set({ page: p > 1 ? String(p - 1) : '' })
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onSize={(n) => set({ size: n === DEFAULT_SIZE ? '' : String(n) })}
            />
          </>
        )}
      </Card>

      {rejecting && <RejectDialog application={rejecting} onClose={() => setRejecting(null)} />}
      {interviewing && <InterviewDialog application={interviewing} onClose={() => setInterviewing(null)} />}
      {creating && <ApplicationForm defaultProfile={profile || undefined} onClose={() => setCreating(false)} />}
      {editing && <ApplicationForm key={editing.id} application={editing} onClose={() => setEditing(null)} />}
      {removing && <DeleteApplication application={removing} onClose={() => setRemoving(null)} />}
    </>
  )
}

function DeleteApplication({ application: a, onClose }: { application: Application; onClose: () => void }) {
  const t = useT()
  const del = useDeleteApplication()
  const toast = useToast()
  return (
    <Modal
      title={t('app.deleteTitle')}
      description={t('app.deleteDesc', { what: appWhat(a) || t('apps.untitled') })}
      confirmLabel={t('common.delete')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(a.id)
        toast(t('app.deleted'))
      }}
    />
  )
}

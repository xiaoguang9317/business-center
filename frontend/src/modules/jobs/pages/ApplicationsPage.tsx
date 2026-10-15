import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BriefcaseBusiness, ExternalLink, Mail, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDate, fmtDateTime, nf } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Button, LinkButton } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { P as CallsP } from '@/modules/calls/permissions'
import { applicationsQuery, profilesQuery, useDeleteApplication, type ApplicationFilters } from '@/modules/jobs/api'
import { ApplicationForm } from '@/modules/jobs/components/ApplicationForm'
import { ProfileName, StagePill } from '@/modules/jobs/components/bits'
import { useT } from '@/modules/jobs/i18n'
import { STAGES, appWhat, isStage, stageLabel } from '@/modules/jobs/lib/stages'
import { P } from '@/modules/jobs/permissions'
import type { Application } from '@/modules/jobs/types'

const PAGE = 25

const senderName = (from: string) => from.replace(/<[^>]*>/, '').replace(/"/g, '').trim() || from

export function ApplicationsPage() {
  const t = useT()
  const can = useCan()
  const manage = can(P.Manage)
  const canMail = can(CallsP.Mail)
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useSearchFlag('new')
  const [editing, setEditing] = useState<Application | null>(null)
  const [removing, setRemoving] = useState<Application | null>(null)
  const [search, setSearch] = useState(params.get('q') ?? '')
  const profiles = useQuery(profilesQuery)

  const profile = params.get('profile') ?? ''
  const stageParam = params.get('stage')
  const stage = isStage(stageParam) ? stageParam : ''
  const q = params.get('q') ?? ''
  const page = Math.max(0, Number(params.get('page')) || 0)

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

  const filters: ApplicationFilters = useMemo(() => ({ profile: profile || undefined, stage, q: q || undefined, limit: PAGE, offset: page * PAGE }), [profile, stage, q, page])
  const list = useQuery(applicationsQuery(filters))
  const rows = list.data?.items
  const total = list.data?.total ?? 0
  const filtered = !!(profile || stage || q || page)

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
          <select className="select" aria-label={t('th.stage')} value={stage} onChange={(e) => set({ stage: e.target.value })}>
            <option value="">{t('apps.anyStage')}</option>
            {STAGES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}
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
            action={manage && !filtered && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={15} /> {t('apps.add')}</Button>}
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
                    const mailHref = a.connection_id && a.message_id ? `/calls/mail?box=${encodeURIComponent(a.connection_id)}&msg=${encodeURIComponent(a.message_id)}` : null
                    const fromMail = !!mailHref
                    return (
                      <tr
                        key={a.id}
                        tabIndex={manage ? 0 : undefined}
                        className={manage ? undefined : 'cursor-default!'}
                        onClick={() => manage && setEditing(a)}
                        onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && manage && setEditing(a)}
                      >
                        <td><StagePill stage={a.stage} /></td>
                        <td className="max-w-[360px]">
                          <div className="truncate font-medium">{a.company || <span className="muted">—</span>}</div>
                          <div className="sub truncate">{a.title || t('apps.untitled')}</div>
                          {fromMail && a.subject && (
                            <div className="sub jobs-mailline truncate" title={`${a.subject} — ${a.from}`}>
                              <Mail size={12} /> {a.subject}{a.from && <> · {t('apps.fromMail', { from: senderName(a.from) })}</>}
                            </div>
                          )}
                        </td>
                        <td>{a.source || <span className="muted">—</span>}</td>
                        <td className="max-w-[180px]"><ProfileName name={a.profile_name} color={a.color} /></td>
                        <td className="whitespace-nowrap"><time dateTime={a.occurred_at} title={fmtDateTime(a.occurred_at)}>{fmtDate(a.occurred_at)}</time></td>
                        <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {mailHref && canMail && (
                            <LinkButton
                              size="sm"
                              variant="ghost"
                              icon
                              to={mailHref}
                              title={t('apps.openMail')}
                              aria-label={t('apps.openMail')}
                            >
                              <ExternalLink size={15} />
                            </LinkButton>
                          )}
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
            {total > PAGE || page > 0 ? (
              <div className="pager">
                <span>{t('pager.range', { from: nf.format(page * PAGE + 1), to: nf.format(Math.min(total, page * PAGE + rows.length)), total: nf.format(total) })}</span>
                <div className="btns">
                  <Button size="sm" disabled={page === 0} onClick={() => set({ page: page > 1 ? String(page - 1) : '' })}>{t('pager.prev')}</Button>
                  <Button size="sm" disabled={(page + 1) * PAGE >= total} onClick={() => set({ page: String(page + 1) })}>{t('pager.next')}</Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </Card>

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

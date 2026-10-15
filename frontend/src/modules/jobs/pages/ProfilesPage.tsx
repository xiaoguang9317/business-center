import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, List, MapPin, MailX, Pencil, RefreshCw, Trash2, Unplug, UserPlus, Users } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { localizeServerError } from '@/core/i18n/serverErrors'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDateTime, initials, nf, relTime } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { useToast } from '@/core/toast/useToast'
import { Button, LinkButton } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { ProviderMark } from '@/modules/calls/components/ProviderMark'
import { profilesQuery, useDeleteProfile } from '@/modules/jobs/api'
import { ProfileForm } from '@/modules/jobs/components/ProfileForm'
import { useT } from '@/modules/jobs/i18n'
import { STAGES, stageLabel } from '@/modules/jobs/lib/stages'
import { useRunSync } from '@/modules/jobs/lib/sync'
import { P } from '@/modules/jobs/permissions'
import type { Profile, ProfileMailbox } from '@/modules/jobs/types'

export function ProfilesPage() {
  const t = useT()
  const can = useCan()
  const manage = can(P.Manage)
  const profiles = useQuery(profilesQuery)
  const sync = useRunSync()
  const [creating, setCreating] = useSearchFlag('new')
  const [editing, setEditing] = useState<Profile | null>(null)
  const [removing, setRemoving] = useState<Profile | null>(null)

  return (
    <>
      <PageHeader
        title={t('nav.profiles')}
        subtitle={t('prof.subtitle')}
        actions={manage && <Button variant="primary" onClick={() => setCreating(true)}><UserPlus size={15} /> {t('prof.new')}</Button>}
      />

      {profiles.error && !profiles.data ? (
        <Card><EmptyState icon={AlertTriangle} title={t('prof.loadFailed')} action={<Button onClick={() => profiles.refetch()}>{t('common.retry')}</Button>}>{profiles.error.message}</EmptyState></Card>
      ) : !profiles.data ? (
        <div className="jprof-grid">{Array.from({ length: 3 }, (_, i) => <div key={i} className="card jprof"><Skeleton className="w-1/2" /><Skeleton /><Skeleton /></div>)}</div>
      ) : !profiles.data.length ? (
        <Card>
          <EmptyState icon={Users} title={t('prof.emptyTitle')} action={manage && <Button variant="primary" onClick={() => setCreating(true)}><UserPlus size={15} /> {t('prof.new')}</Button>}>
            {t('prof.emptyBody')}
          </EmptyState>
        </Card>
      ) : (
        <div className="jprof-grid">
          {profiles.data.map((p) => {
            const syncing = sync.target !== null && (sync.target === '' || sync.target === p.id)
            return (
              <article key={p.id} className="card jprof" style={{ '--c': personColor(p.color) } as CSSProperties}>
                <div className="head">
                  <span className="av" aria-hidden="true">{initials(p.full_name)}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate">{p.full_name}</h3>
                    <div className="meta">
                      {p.role && <span className="truncate">{p.role}</span>}
                      {p.location && <span className="inline-flex min-w-0 items-center gap-1"><MapPin size={12} className="flex-none" /><span className="truncate">{p.location}</span></span>}
                    </div>
                  </div>
                </div>

                {p.mailboxes.length ? (
                  <ul className="boxes">
                    {p.mailboxes.map((m) => <MailboxRow key={m.id} box={m} />)}
                  </ul>
                ) : (
                  <div className="nobox"><MailX size={14} /> {t('prof.noMailboxes')}</div>
                )}

                <div>
                  <div className="counts-k">
                    <span>{t('prof.allTime')}</span>
                    <span>{t('prof.last30', { n: nf.format(p.applied_30) })}</span>
                  </div>
                  <div className="counts">
                    {STAGES.map((s) => (
                      <div key={s} className={`c-${s}`}>
                        <b>{nf.format(p[s])}</b>
                        <span>{stageLabel(s)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {p.notes && <p className="notes">{p.notes}</p>}

                <div className="foot">
                  <LinkButton size="sm" to={`/jobs/applications?profile=${p.id}`}><List size={14} /> {t('prof.viewApps')}</LinkButton>
                  {manage && p.mailboxes.length > 0 && (
                    <Button size="sm" onClick={() => sync.run(p.id)} disabled={sync.pending && !syncing} loading={syncing} loadingText={t('sync.running')} aria-label={t('sync.profileAria', { name: p.full_name })} title={t('sync.firstHint')}>
                      <RefreshCw size={14} /> {t('sync.profile')}
                    </Button>
                  )}
                  <span className="flex-1" />
                  {manage && (
                    <>
                      <Button size="sm" variant="ghost" icon title={t('common.edit')} aria-label={t('prof.editAria', { name: p.full_name })} onClick={() => setEditing(p)}><Pencil size={15} /></Button>
                      <Button size="sm" variant="ghost" icon title={t('common.delete')} aria-label={t('prof.deleteAria', { name: p.full_name })} onClick={() => setRemoving(p)}><Trash2 size={15} /></Button>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {creating && <ProfileForm onClose={() => setCreating(false)} />}
      {editing && <ProfileForm key={editing.id} profile={editing} onClose={() => setEditing(null)} />}
      {removing && <DeleteProfile profile={removing} onClose={() => setRemoving(null)} />}
    </>
  )
}

function MailboxRow({ box: m }: { box: ProfileMailbox }) {
  const t = useT()
  return (
    <li>
      <ProviderMark provider={m.provider} size={15} />
      <span className="email" title={m.email}>{m.email}</span>
      {m.status === 'disconnected' ? (
        <span className="st off"><Unplug size={12} /> {t('prof.disconnected')}</span>
      ) : m.last_error ? (
        <span className="st err" title={localizeServerError(m.last_error)}><AlertTriangle size={12} /> <span className="truncate">{t('prof.syncError')}: {localizeServerError(m.last_error)}</span></span>
      ) : m.status === 'error' ? (
        <span className="st err"><AlertTriangle size={12} /> <span className="truncate">{t('prof.needsReconnect')}</span></span>
      ) : m.last_synced_at ? (
        <span className="st" title={fmtDateTime(m.last_synced_at)}><CheckCircle2 size={12} className="text-good" /> {t('prof.synced', { time: relTime(m.last_synced_at) })}</span>
      ) : (
        <span className="st">{t('prof.notSynced')}</span>
      )}
    </li>
  )
}

function DeleteProfile({ profile: p, onClose }: { profile: Profile; onClose: () => void }) {
  const t = useT()
  const del = useDeleteProfile()
  const toast = useToast()
  return (
    <Modal
      title={t('pf.deleteTitle', { name: p.full_name })}
      description={t('pf.deleteDesc', { count: p.applied + p.interview + p.rejected + p.offer })}
      confirmLabel={t('common.delete')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(p.id)
        toast(t('pf.deleted'))
      }}
    />
  )
}

import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Download, KeyRound, List, MapPin, MailX, Pencil, Puzzle, Trash2, Unplug, UserPlus, Users } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDateTime, initials, nf, relTime } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { useToast } from '@/core/toast/useToast'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CodeBox, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { ProviderMark } from '@/modules/calls/components/ProviderMark'
import { profilesQuery, useCreateExtensionKey, useDeleteExtensionKey, useDeleteProfile } from '@/modules/jobs/api'
import { ProfileForm } from '@/modules/jobs/components/ProfileForm'
import { useT } from '@/modules/jobs/i18n'
import { STAGES, stageLabel } from '@/modules/jobs/lib/stages'
import { P } from '@/modules/jobs/permissions'
import type { NewExtensionKey, Profile, ProfileMailbox } from '@/modules/jobs/types'

const EXTENSION_ZIP = '/downloads/tianxia-job-tracker.zip'

export function ProfilesPage() {
  const t = useT()
  const can = useCan()
  const manage = can(P.Manage)
  const profiles = useQuery(profilesQuery)
  const [creating, setCreating] = useSearchFlag('new')
  const [editing, setEditing] = useState<Profile | null>(null)
  const [removing, setRemoving] = useState<Profile | null>(null)

  return (
    <>
      <PageHeader
        title={t('nav.profiles')}
        subtitle={t('prof.subtitle')}
        actions={
          <>
            <a className="btn" href={EXTENSION_ZIP} download title={t('ext.downloadHint')}><Download size={15} /> {t('ext.download')}</a>
            {manage && <Button variant="primary" onClick={() => setCreating(true)}><UserPlus size={15} /> {t('prof.new')}</Button>}
          </>
        }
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
          {profiles.data.map((p) => (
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

              <ExtensionSection profile={p} manage={manage} />

              <div>
                <div className="counts-k">
                  <span>{t('prof.allTime', { n: nf.format(p.total) })}</span>
                  <span>{t('prof.last30', { n: nf.format(p.last_30) })}</span>
                </div>
                <div className="counts">
                  {STAGES.map((s) => (
                    <div key={s} className={`c-${s}`} title={`${stageLabel(s)}: ${nf.format(p.stages?.[s] ?? 0)}`}>
                      <b>{nf.format(p.stages?.[s] ?? 0)}</b>
                      <span>{stageLabel(s)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {p.mailboxes.length > 0 && (
                <ul className="boxes" aria-label={t('prof.mailboxes')}>
                  {p.mailboxes.map((m) => <MailboxRow key={m.id} box={m} />)}
                </ul>
              )}

              {p.notes && <p className="notes">{p.notes}</p>}

              <div className="foot">
                <LinkButton size="sm" to={`/jobs/applications?profile=${p.id}`}><List size={14} /> {t('prof.viewApps')}</LinkButton>
                <span className="flex-1" />
                {manage && (
                  <>
                    <Button size="sm" variant="ghost" icon title={t('common.edit')} aria-label={t('prof.editAria', { name: p.full_name })} onClick={() => setEditing(p)}><Pencil size={15} /></Button>
                    <Button size="sm" variant="ghost" icon title={t('common.delete')} aria-label={t('prof.deleteAria', { name: p.full_name })} onClick={() => setRemoving(p)}><Trash2 size={15} /></Button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {creating && <ProfileForm onClose={() => setCreating(false)} />}
      {editing && <ProfileForm key={editing.id} profile={editing} onClose={() => setEditing(null)} />}
      {removing && <DeleteProfile profile={removing} onClose={() => setRemoving(null)} />}
    </>
  )
}

/** The profile's browser-extension key: status, create / replace / remove. */
function ExtensionSection({ profile: p, manage }: { profile: Profile; manage: boolean }) {
  const t = useT()
  const toast = useToast()
  const create = useCreateExtensionKey()
  const [confirm, setConfirm] = useState<'replace' | 'remove' | null>(null)
  const [created, setCreated] = useState<NewExtensionKey | null>(null)
  const ext = p.extension

  const makeKey = () => create.mutateAsync(p.id).then(setCreated)

  return (
    <section className="jext" aria-label={t('ext.title')}>
      <div className="jext-head">
        <span className="jext-ico" aria-hidden="true"><Puzzle size={15} /></span>
        <div className="min-w-0 flex-1">
          <div className="jext-title">{t('ext.title')}</div>
          <div className="jext-status">
            {!ext ? (
              <span className="st off">{t('ext.none')}</span>
            ) : ext.last_used_at ? (
              <span className="st on" title={fmtDateTime(ext.last_used_at)}><span className="dot" aria-hidden="true" />{t('ext.connected', { time: relTime(ext.last_used_at) })}</span>
            ) : (
              <span className="st wait" title={fmtDateTime(ext.created_at)}><span className="dot" aria-hidden="true" />{t('ext.unused')}</span>
            )}
          </div>
        </div>
      </div>
      {manage && (
        <div className="jext-actions">
          <Button
            size="sm"
            variant={ext ? 'default' : 'primary'}
            loading={create.isPending}
            loadingText={t('ext.creating')}
            aria-label={ext ? t('ext.replaceAria', { name: p.full_name }) : t('ext.createAria', { name: p.full_name })}
            onClick={() => (ext ? setConfirm('replace') : makeKey().catch((e: Error) => toast(e.message, 'err')))}
          >
            <KeyRound size={14} /> {ext ? t('ext.replace') : t('ext.create')}
          </Button>
          {ext && (
            <Button size="sm" variant="ghost" aria-label={t('ext.removeAria', { name: p.full_name })} onClick={() => setConfirm('remove')}>
              {t('ext.remove')}
            </Button>
          )}
        </div>
      )}

      {confirm === 'replace' && (
        <Modal
          title={t('ext.replaceTitle')}
          description={t('ext.replaceDesc', { name: p.full_name })}
          confirmLabel={t('ext.replace')}
          danger
          onClose={() => setConfirm(null)}
          onConfirm={makeKey}
        />
      )}
      {confirm === 'remove' && <RemoveKey profile={p} onClose={() => setConfirm(null)} />}
      {created && <KeyDialog name={p.full_name} created={created} onClose={() => setCreated(null)} />}
    </section>
  )
}

function RemoveKey({ profile: p, onClose }: { profile: Profile; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const del = useDeleteExtensionKey()
  return (
    <Modal
      title={t('ext.removeTitle')}
      description={t('ext.removeDesc', { name: p.full_name })}
      confirmLabel={t('ext.remove')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(p.id)
        toast(t('ext.removed'))
      }}
    />
  )
}

/** Shows the new key once, with the server address and the setup steps. */
function KeyDialog({ name, created, onClose }: { name: string; created: NewExtensionKey; onClose: () => void }) {
  const t = useT()
  const server = created.server || window.location.origin
  const code = (c: ReactNode) => <code>{c}</code>
  const b = (c: ReactNode) => <b>{c}</b>
  return (
    <Modal title={t('ext.keyTitle', { name })} description={t('ext.keyDesc')} confirmLabel={t('ext.done')} cancelLabel={null} dismissible={false} onClose={onClose} onConfirm={() => undefined}>
      <div className="jext-once" role="note"><AlertTriangle size={14} /> {t('ext.once')}</div>
      <div>
        <div className="section-title">{t('ext.key')}</div>
        <CodeBox text={created.key} label={t('ext.key')} wrap />
      </div>
      <div>
        <div className="section-title">{t('ext.server')}</div>
        <CodeBox text={server} label={t('ext.server')} wrap />
      </div>
      <ol className="jext-steps">
        <li>{t.rich('ext.step1', { a: (c) => <a href={EXTENSION_ZIP} download>{c}</a> })}</li>
        <li>{t.rich('ext.step2', { code, b })}</li>
        <li>{t.rich('ext.step3', { b })}</li>
        <li>{t('ext.step4')}</li>
      </ol>
    </Modal>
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
      ) : m.status === 'error' ? (
        <span className="st err"><MailX size={12} /> <span className="truncate">{t('prof.needsReconnect')}</span></span>
      ) : null}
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
      description={t('pf.deleteDesc', { count: p.total })}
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

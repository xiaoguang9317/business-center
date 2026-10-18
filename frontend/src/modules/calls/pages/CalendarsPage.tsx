import { localizeServerError } from '@/core/i18n/serverErrors'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarDays, CalendarPlus, CheckCircle2, Link2, Mail, MailCheck, Pencil, Plug, RefreshCw, Trash2, Unplug, UserPlus } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useAuth, useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDate, fmtDateTime, relTime } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CardHeader, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { CheckCard, Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import {
  configQuery,
  connectSelf,
  connectionsQuery,
  invitesQuery,
  useDeleteConnection,
  useDeleteInvite,
  useUpdateConnection,
} from '@/modules/calls/api'
import { InviteDialog, SetupNotice } from '@/modules/calls/components/InviteDialog'
import { GoogleMark, MicrosoftMark, ProviderMark } from '@/modules/calls/components/ProviderMark'
import { mailProviderName, providerName, wantsKey } from '@/modules/calls/lib/providers'
import { PERSON_SLOTS, personColor, personColorName } from '@/modules/calls/lib/people'
import { P } from '@/modules/calls/permissions'
import { useT } from '@/modules/calls/i18n'
import type { Connection, Invite, Provider } from '@/modules/calls/types'
import { Face } from '@/ui/Face'
import { PhotoPicker } from '@/ui/PhotoPicker'
import { api } from '@/core/api/client'

export function CalendarsPage() {
  const t = useT()
  const config = useQuery(configQuery)
  const people = useQuery(connectionsQuery)
  const invites = useQuery(invitesQuery)
  const toast = useToast()
  const can = useCan()
  const { user } = useAuth()
  const [inviting, setInviting] = useSearchFlag('invite')
  const [reconnect, setReconnect] = useState<Connection | null>(null)
  const [editing, setEditing] = useState<Connection | null>(null)
  const [removing, setRemoving] = useState<Connection | null>(null)
  const [connectingMine, setConnectingMine] = useState(false)
  const providers = config.data?.providers ?? { google: false, microsoft: false }
  const configured = providers.google || providers.microsoft
  const calendars = people.data?.filter((c) => c.calendar)

  return (
    <>
      <PageHeader
        title={t('nav.calendars')}
        subtitle={t('cal.subtitle')}
        actions={
          <>
            {can(P.Settings) && <LinkButton variant="ghost" to="/calls/integrations"><Plug size={15} /> {t('nav.integrations')}</LinkButton>}
            {configured && (
              <>
                <Button onClick={() => setConnectingMine(true)}><Link2 size={15} /> {t('common.connectMine')}</Button>
                <Button variant="primary" onClick={() => setInviting(true)}><UserPlus size={15} /> {t('common.invitePerson')}</Button>
              </>
            )}
          </>
        }
      />

      {config.data && !configured && <SetupNotice text={t('setup.noneCal')} />}

      {people.error && !people.data ? (
        <Card><EmptyState icon={AlertTriangle} title={t('cal.loadFailed')}>{people.error.message}</EmptyState></Card>
      ) : !calendars ? (
        <div className="people-grid">{Array.from({ length: 3 }, (_, i) => <div key={i} className="card person-card"><Skeleton className="w-1/2" /><Skeleton /></div>)}</div>
      ) : calendars.length === 0 ? (
        configured && (
          <Card>
            <EmptyState icon={CalendarPlus} title={t('cal.emptyTitle')} action={<Button variant="primary" onClick={() => setInviting(true)}><UserPlus size={15} /> {t('common.invitePerson')}</Button>}>
              {t('cal.emptyBody')}
            </EmptyState>
          </Card>
        )
      ) : (
        <div className="people-grid">
          {calendars.map((c) => (
            <article key={c.id} className="card person-card" style={{ '--c': personColor(c.color) } as CSSProperties}>
              <div className="head">
                <span className="av"><Face name={c.person_name} photoId={c.photo_id} /></span>
                <div className="min-w-0 flex-1">
                  <h3>{c.person_name}</h3>
                  <div className="mail">{c.email}</div>
                </div>
                <span className="prov-badge" title={t('cal.providerCalendar', { provider: providerName(c.provider) })}><ProviderMark provider={c.provider} size={15} /></span>
              </div>
              {c.status === 'error' ? (
                <div className="err"><b>{t('cal.needsReconnect')}</b> {localizeServerError(c.last_error)}</div>
              ) : (
                <div className="state">
                  <CheckCircle2 size={14} className="text-good" />
                  {c.last_synced_at ? t('cal.synced', { time: relTime(c.last_synced_at) }) : t('cal.connected', { date: fmtDate(c.connected_at) })}
                  {c.mail && <span className="role-chip ml-auto"><MailCheck />{mailProviderName(c.provider)}</span>}
                </div>
              )}
              <div className="foot">
                <Button size="sm" onClick={() => setEditing(c)}><Pencil size={14} /> {t('common.edit')}</Button>
                <Button size="sm" onClick={() => setReconnect(c)} title={t('cal.reconnectTitle')}><RefreshCw size={14} /> {t('common.reconnect')}</Button>
                <span className="flex-1" />
                <Button size="sm" variant="ghost" icon aria-label={t('cal.disconnectAria', { name: c.person_name })} title={t('common.disconnect')} onClick={() => setRemoving(c)}><Unplug size={15} /></Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {!!invites.data?.length && (
        <Card className="mt-4">
          <CardHeader title={t('cal.pending')} subtitle={t('cal.pendingSub')} />
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>{t('cal.th.person')}</th><th>{t('cal.th.created')}</th><th>{t('cal.th.expires')}</th><th className="text-right!">{t('cal.th.link')}</th></tr></thead>
              <tbody>
                {invites.data.map((i) => <InviteRow key={i.id} invite={i} />)}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
      {connectingMine && <ConnectMineDialog providers={providers} name={user?.name || user?.username || ''} onClose={() => setConnectingMine(false)} onError={(m) => toast(m, 'err')} />}
      {reconnect && <InviteDialog person={reconnect} onClose={() => setReconnect(null)} />}
      {editing && <EditPerson connection={editing} onClose={() => setEditing(null)} />}
      {removing && <RemovePerson connection={removing} onClose={() => setRemoving(null)} />}
    </>
  )
}

function InviteRow({ invite }: { invite: Invite }) {
  const t = useT()
  const del = useDeleteInvite()
  const toast = useToast()
  return (
    <tr className="cursor-default!">
      <td>
        <div>{invite.person_name}</div>
        <div className="sub">{invite.email_hint ? `${invite.email_hint} · ` : ''}{t(`cal.asks.${wantsKey({ calendar: invite.want_calendar, mail: invite.want_mail })}`)}</div>
      </td>
      <td className="sub">{fmtDateTime(invite.created_at)}{invite.created_by && ` · ${invite.created_by}`}</td>
      <td className="sub">{fmtDate(invite.expires_at)}</td>
      <td>
        <div className="row-actions">
          {invite.url && <CopyButton text={invite.url} label={t('common.inviteLink')} variant="default">{t('common.copyLink')}</CopyButton>}
          <Button
            size="sm"
            variant="ghost"
            icon
            aria-label={t('cal.revokeAria')}
            title={t('cal.revoke')}
            onClick={() => del.mutate(invite.id, { onSuccess: () => toast(t('cal.revoked')), onError: (e) => toast(e.message, 'err') })}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </td>
    </tr>
  )
}

function EditPerson({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const t = useT()
  const update = useUpdateConnection()
  const toast = useToast()
  const [name, setName] = useState(connection.person_name)
  const [color, setColor] = useState(connection.color)
  const qc = useQueryClient()
  const [photo, setPhoto] = useState(connection.photo_id)
  const [photoBusy, setPhotoBusy] = useState(false)
  // the photo saves right away (the name and color with "Save")
  const savePhoto = async (run: () => Promise<Connection>) => {
    setPhotoBusy(true)
    try {
      setPhoto((await run()).photo_id)
      await qc.invalidateQueries({ queryKey: ['calls'] })
    } finally {
      setPhotoBusy(false)
    }
  }
  return (
    <Modal
      title={t('edit.title', { name: connection.person_name })}
      description={connection.email}
      confirmLabel={t('common.save')}
      onClose={onClose}
      onConfirm={async () => {
        await update.mutateAsync({ id: connection.id, person_name: name, color })
        toast(t('edit.saved'))
      }}
    >
      <Field label={t('edit.photo')}>
        <PhotoPicker
          name={name || connection.person_name}
          photoId={photo}
          busy={photoBusy}
          onPick={(file) => savePhoto(() => api<Connection>(`/api/calls/connections/${connection.id}/photo`, { method: 'PUT', body: file }))}
          onRemove={() => savePhoto(() => api<Connection>(`/api/calls/connections/${connection.id}/photo`, { method: 'DELETE' }))}
        />
      </Field>
      <Field label={t('edit.nameOnSchedule')} htmlFor="ep-name">
        <input id="ep-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t('edit.color')}>
        <div className="swatches" role="radiogroup" aria-label={t('edit.color')}>
          {Array.from({ length: PERSON_SLOTS }, (_, i) => (
            <button
              key={i}
              type="button"
              className="swatch"
              role="radio"
              aria-checked={color === i}
              aria-pressed={color === i}
              aria-label={personColorName(i)}
              title={personColorName(i)}
              style={{ '--c': personColor(i) } as CSSProperties}
              onClick={() => setColor(i)}
            />
          ))}
        </div>
      </Field>
    </Modal>
  )
}

function RemovePerson({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const t = useT()
  const del = useDeleteConnection()
  const toast = useToast()
  return (
    <Modal
      title={t('remove.title', { name: connection.person_name })}
      description={connection.mail ? t('remove.descMail') : t('remove.desc')}
      confirmLabel={t('common.disconnect')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(connection.id)
        toast(t('remove.toast', { name: connection.person_name }))
      }}
    />
  )
}

/** Connect the signed-in user's own calendar with Google or Microsoft. */
function ConnectMineDialog({ providers, name, onClose, onError }: {
  providers: Record<Provider, boolean>
  name: string
  onClose: () => void
  onError: (msg: string) => void
}) {
  const t = useT()
  const [provider, setProvider] = useState<Provider>(providers.google ? 'google' : 'microsoft')
  const [calendar, setCalendar] = useState(true)
  const [mail, setMail] = useState(false)
  return (
    <Modal
      title={t('common.connectMine')}
      description={t('mine.desc')}
      confirmLabel={t('common.continue')}
      onClose={onClose}
      onConfirm={async () => {
        if (!calendar && !mail) throw new Error(t('invite.chooseOne'))
        try {
          const { url } = await connectSelf(name, provider, { calendar, mail })
          window.location.assign(url)
          return false
        } catch (e) {
          onError((e as Error).message)
        }
      }}
    >
      <div className="flex flex-col gap-2">
        {providers.google && (
          <CheckCard checked={provider === 'google'} onChange={() => setProvider('google')} title={<span className="inline-flex items-center gap-2"><GoogleMark size={15} /> Google</span>} description={t('mine.googleDesc')} />
        )}
        {providers.microsoft && (
          <CheckCard checked={provider === 'microsoft'} onChange={() => setProvider('microsoft')} title={<span className="inline-flex items-center gap-2"><MicrosoftMark size={15} /> Microsoft</span>} description={t('mine.msDesc')} />
        )}
      </div>
      <Field label={t('mine.share')}>
        <div className="flex flex-col gap-2">
          <CheckCard
            checked={calendar}
            onChange={setCalendar}
            title={<span className="inline-flex items-center gap-2"><CalendarDays size={15} /> {t('common.calendar')}</span>}
            description={t('mine.calendarDesc')}
          />
          <CheckCard
            checked={mail}
            onChange={setMail}
            title={<span className="inline-flex items-center gap-2"><Mail size={15} /> {t('invite.mailReadOnly')}</span>}
            description={provider === 'google' ? t('mine.mailDescGoogle') : t('mine.mailDescMs')}
          />
        </div>
      </Field>
    </Modal>
  )
}

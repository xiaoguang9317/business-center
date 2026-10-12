import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarPlus, CheckCircle2, Copy, Link2, Mail, MailCheck, Pencil, RefreshCw, Send, Trash2, Unplug, UserPlus } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useAuth } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDate, fmtDateTime, initials, relTime } from '@/core/lib/format'
import { useCopy, useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Card, CardHeader, CodeBox, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { CheckCard, Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import {
  configQuery,
  connectSelf,
  connectionsQuery,
  invitesQuery,
  useCreateInvite,
  useDeleteConnection,
  useDeleteInvite,
  useUpdateConnection,
} from '@/modules/calls/api'
import { GoogleMark, MicrosoftMark, ProviderMark } from '@/modules/calls/components/ProviderMark'
import { providerName } from '@/modules/calls/lib/providers'
import { PERSON_NAMES, PERSON_SLOTS, personColor } from '@/modules/calls/lib/people'
import type { Connection, Invite, Provider } from '@/modules/calls/types'

export function CalendarsPage() {
  const config = useQuery(configQuery)
  const people = useQuery(connectionsQuery)
  const invites = useQuery(invitesQuery)
  const toast = useToast()
  const { user } = useAuth()
  const [inviting, setInviting] = useSearchFlag('invite')
  const [reconnect, setReconnect] = useState<Connection | null>(null)
  const [editing, setEditing] = useState<Connection | null>(null)
  const [removing, setRemoving] = useState<Connection | null>(null)
  const [connectingMine, setConnectingMine] = useState(false)
  const providers = config.data?.providers ?? { google: false, microsoft: false }
  const configured = providers.google || providers.microsoft

  return (
    <>
      <PageHeader
        title="Calendars"
        subtitle="People whose Google or Outlook calendar is shared with Business Center (read-only), plus Gmail where they allowed it."
        actions={
          configured && (
            <>
              <Button onClick={() => setConnectingMine(true)}><Link2 size={15} /> Connect my calendar</Button>
              <Button variant="primary" onClick={() => setInviting(true)}><UserPlus size={15} /> Invite a person</Button>
            </>
          )
        }
      />

      {config.data && !providers.google && <GoogleSetup redirectURL={config.data.google_redirect_url || `${window.location.origin}/api/calls/oauth/callback`} />}
      {config.data && !providers.microsoft && <MicrosoftSetup redirectURL={config.data.microsoft_redirect_url || `${window.location.origin}/api/calls/oauth/microsoft/callback`} compact={configured} />}

      {people.error && !people.data ? (
        <Card><EmptyState icon={AlertTriangle} title="Could not load calendars">{people.error.message}</EmptyState></Card>
      ) : !people.data ? (
        <div className="people-grid">{Array.from({ length: 3 }, (_, i) => <div key={i} className="card person-card"><Skeleton className="w-1/2" /><Skeleton /></div>)}</div>
      ) : people.data.length === 0 ? (
        configured && (
          <Card>
            <EmptyState icon={CalendarPlus} title="No calendars connected yet" action={<Button variant="primary" onClick={() => setInviting(true)}><UserPlus size={15} /> Invite a person</Button>}>
              Send someone a link. They sign in with Google once and approve read-only access — their events then show on the schedule.
            </EmptyState>
          </Card>
        )
      ) : (
        <div className="people-grid">
          {people.data.map((c) => (
            <article key={c.id} className="card person-card" style={{ '--c': personColor(c.color) } as CSSProperties}>
              <div className="head">
                <span className="av">{initials(c.person_name)}</span>
                <div className="min-w-0 flex-1">
                  <h3>{c.person_name}</h3>
                  <div className="mail">{c.email}</div>
                </div>
                <span className="prov-badge" title={`${providerName(c.provider)} calendar`}><ProviderMark provider={c.provider} size={15} /></span>
              </div>
              {c.status === 'error' ? (
                <div className="err"><b>Needs reconnecting.</b> {c.last_error}</div>
              ) : (
                <div className="state">
                  <CheckCircle2 size={14} className="text-good" />
                  {c.last_synced_at ? <>Synced {relTime(c.last_synced_at)}</> : <>Connected {fmtDate(c.connected_at)}</>}
                  {c.mail && <span className="role-chip ml-auto"><MailCheck />Gmail</span>}
                </div>
              )}
              <div className="foot">
                <Button size="sm" onClick={() => setEditing(c)}><Pencil size={14} /> Edit</Button>
                <Button size="sm" onClick={() => setReconnect(c)} title="Send a new connect link"><RefreshCw size={14} /> Reconnect</Button>
                <span className="flex-1" />
                <Button size="sm" variant="ghost" icon aria-label={`Disconnect ${c.person_name}`} title="Disconnect" onClick={() => setRemoving(c)}><Unplug size={15} /></Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {!!invites.data?.length && (
        <Card className="mt-4">
          <CardHeader title="Pending invites" subtitle="Links that haven’t been used yet. They expire after 7 days." />
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Person</th><th>Created</th><th>Expires</th><th className="text-right!">Link</th></tr></thead>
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
  const del = useDeleteInvite()
  const toast = useToast()
  return (
    <tr className="cursor-default!">
      <td>
        <div>{invite.person_name}</div>
        <div className="sub">{invite.email_hint ? `${invite.email_hint} · ` : ''}{invite.want_mail ? 'Calendar + Gmail' : 'Calendar'}</div>
      </td>
      <td className="sub">{fmtDateTime(invite.created_at)}{invite.created_by && ` · ${invite.created_by}`}</td>
      <td className="sub">{fmtDate(invite.expires_at)}</td>
      <td>
        <div className="row-actions">
          {invite.url && <CopyButton text={invite.url} label="Invite link" variant="default">Copy link</CopyButton>}
          <Button
            size="sm"
            variant="ghost"
            icon
            aria-label="Revoke invite"
            title="Revoke"
            onClick={() => del.mutate(invite.id, { onSuccess: () => toast('Invite revoked'), onError: (e) => toast(e.message, 'err') })}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </td>
    </tr>
  )
}

/** Create a connect link; shows it with copy + email buttons once created. */
function InviteDialog({ person, onClose }: { person?: Connection; onClose: () => void }) {
  const create = useCreateInvite()
  const copy = useCopy()
  const [name, setName] = useState(person?.person_name ?? '')
  const [email, setEmail] = useState(person?.email ?? '')
  const [wantMail, setWantMail] = useState(person?.mail ?? false)
  const [created, setCreated] = useState<Invite | null>(null)

  if (created) {
    const subject = encodeURIComponent('Please connect your calendar')
    const body = encodeURIComponent(`Hi ${created.person_name},\n\nPlease connect your Google Calendar so we can schedule interviews around your availability (read-only access):\n\n${created.url}\n\nThe link expires on ${fmtDate(created.expires_at)}.`)
    return (
      <Modal
        title={`Link for ${created.person_name}`}
        description="Send this link to the person. They sign in with Google and approve read-only calendar access."
        confirmLabel="Done"
        onClose={onClose}
        onConfirm={() => {}}
      >
        <CodeBox text={created.url} label="Invite link" wrap />
        <div className="flex gap-2">
          <Button onClick={() => copy(created.url, 'Invite link')}><Copy size={15} /> Copy link</Button>
          {created.email_hint && <a className="btn" href={`mailto:${created.email_hint}?subject=${subject}&body=${body}`}><Mail size={15} /> Email it</a>}
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      title={person ? `Reconnect ${person.person_name}` : 'Invite a person'}
      description={person ? 'Creates a new link. When they approve again, the existing calendar is updated.' : 'Creates a personal link to connect their Google Calendar.'}
      confirmLabel="Create link"
      onClose={onClose}
      onConfirm={async () => {
        const inv = await create.mutateAsync({ person_name: name, email, want_mail: wantMail })
        setCreated(inv)
        return false
      }}
    >
      <Field label="Name" htmlFor="inv-name" hint="Shown on the schedule.">
        <input id="inv-name" className="input" maxLength={120} placeholder="Ann Lee" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={<>Account email <span className="muted">(optional)</span></>} htmlFor="inv-email" hint="Pre-selects this account on the Google or Microsoft sign-in screen.">
        <input id="inv-email" className="input" type="email" maxLength={200} placeholder="ann@gmail.com or ann@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <CheckCard
        checked={wantMail}
        onChange={setWantMail}
        title="Also request read-only Gmail access"
        description="Google accounts only. They can untick it on Google’s screen; Microsoft accounts share the calendar only."
      />
    </Modal>
  )
}

function EditPerson({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const update = useUpdateConnection()
  const toast = useToast()
  const [name, setName] = useState(connection.person_name)
  const [color, setColor] = useState(connection.color)
  return (
    <Modal
      title={`Edit ${connection.person_name}`}
      description={connection.email}
      confirmLabel="Save"
      onClose={onClose}
      onConfirm={async () => {
        await update.mutateAsync({ id: connection.id, person_name: name, color })
        toast('Saved')
      }}
    >
      <Field label="Name on the schedule" htmlFor="ep-name">
        <input id="ep-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Color">
        <div className="swatches" role="radiogroup" aria-label="Color">
          {Array.from({ length: PERSON_SLOTS }, (_, i) => (
            <button
              key={i}
              type="button"
              className="swatch"
              role="radio"
              aria-checked={color === i}
              aria-pressed={color === i}
              aria-label={PERSON_NAMES[i]}
              title={PERSON_NAMES[i]}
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
  const del = useDeleteConnection()
  const toast = useToast()
  return (
    <Modal
      title={`Disconnect ${connection.person_name}?`}
      description="Their events disappear from the schedule and Business Center’s access is revoked at Google. Interviews they run are kept."
      confirmLabel="Disconnect"
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(connection.id)
        toast(`${connection.person_name} disconnected`)
      }}
    />
  )
}

/** Shown until GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are configured. */
function GoogleSetup({ redirectURL }: { redirectURL: string }) {
  const env = `GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
APP_URL=http://localhost:5173`
  return (
    <Card className="mb-4">
      <CardHeader title="Connect Google Calendar" subtitle="One-time setup by an administrator (about 5 minutes)" action={<Send size={18} className="text-muted" />} />
      <div className="card-body grid gap-6 lg:grid-cols-2">
        <ol className="setup-steps">
          <li>Open <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">Google Cloud Console</a> and create (or pick) a project.</li>
          <li><b>APIs &amp; Services → Library</b>: enable the <b>Google Calendar API</b>.</li>
          <li><b>OAuth consent screen</b>: choose <b>External</b>, fill in the app name, and add the scope <code>calendar.readonly</code>. While the app is in testing, add each person’s Gmail under <b>Test users</b>.</li>
          <li><b>Credentials → Create credentials → OAuth client ID</b>: type <b>Web application</b>. Under <b>Authorized redirect URIs</b>, add the address on the right.</li>
          <li>Put the client ID and secret in <code>backend/.env</code> and restart the server.</li>
        </ol>
        <div className="flex flex-col gap-4">
          <div><div className="section-title">Authorized redirect URI</div><CodeBox text={redirectURL} label="Redirect URI" wrap /></div>
          <div><div className="section-title">backend/.env</div><CodeBox text={env} label=".env lines" /></div>
          <p className="text-[12.5px] text-muted">Set <code>APP_URL</code> to the address you open Business Center at. The redirect URI is derived from it (or set <code>GOOGLE_REDIRECT_URL</code>).</p>
        </div>
      </div>
    </Card>
  )
}

/** Connect the signed-in user's own calendar with Google or Microsoft. */
function ConnectMineDialog({ providers, name, onClose, onError }: {
  providers: Record<Provider, boolean>
  name: string
  onClose: () => void
  onError: (msg: string) => void
}) {
  const [provider, setProvider] = useState<Provider>(providers.google ? 'google' : 'microsoft')
  const [wantMail, setWantMail] = useState(false)
  return (
    <Modal
      title="Connect my calendar"
      description="You’ll be sent to sign in and approve read-only access, then brought back here."
      confirmLabel="Continue"
      onClose={onClose}
      onConfirm={async () => {
        try {
          const { url } = await connectSelf(name, provider, provider === 'google' && wantMail)
          window.location.assign(url)
          return false
        } catch (e) {
          onError((e as Error).message)
        }
      }}
    >
      <div className="flex flex-col gap-2">
        {providers.google && (
          <CheckCard checked={provider === 'google'} onChange={() => setProvider('google')} title={<span className="inline-flex items-center gap-2"><GoogleMark size={15} /> Google</span>} description="Gmail or Google Workspace calendar" />
        )}
        {providers.microsoft && (
          <CheckCard checked={provider === 'microsoft'} onChange={() => setProvider('microsoft')} title={<span className="inline-flex items-center gap-2"><MicrosoftMark size={15} /> Microsoft</span>} description="Outlook.com or Microsoft 365 calendar" />
        )}
      </div>
      {provider === 'google' && (
        <CheckCard checked={wantMail} onChange={setWantMail} title="Also share my Gmail (read-only)" description="Lets people with mail access read your inbox in Business Center." />
      )}
    </Modal>
  )
}

/** Shown until MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET are configured. */
function MicrosoftSetup({ redirectURL, compact }: { redirectURL: string; compact: boolean }) {
  const env = `MICROSOFT_CLIENT_ID=your-application-client-id
MICROSOFT_CLIENT_SECRET=your-client-secret-value
MICROSOFT_TENANT=common`
  return (
    <Card className="mb-4">
      <CardHeader
        title={<span className="inline-flex items-center gap-2"><MicrosoftMark /> {compact ? 'Add Outlook calendars' : 'Connect Outlook / Microsoft 365'}</span>}
        subtitle="One-time setup by an administrator (about 5 minutes)"
      />
      <div className="card-body grid gap-6 lg:grid-cols-2">
        <ol className="setup-steps">
          <li>Open <a href="https://entra.microsoft.com/" target="_blank" rel="noreferrer">Microsoft Entra admin center</a> → <b>App registrations → New registration</b>.</li>
          <li>Supported account types: <b>Accounts in any organizational directory and personal Microsoft accounts</b> (matches <code>MICROSOFT_TENANT=common</code>).</li>
          <li>Redirect URI: platform <b>Web</b>, with the address on the right.</li>
          <li><b>API permissions → Microsoft Graph → Delegated</b>: add <code>Calendars.Read</code>, <code>User.Read</code>, <code>offline_access</code>.</li>
          <li><b>Certificates &amp; secrets → New client secret</b>. Put the Application (client) ID and the secret <b>value</b> in <code>backend/.env</code>, then restart the server.</li>
        </ol>
        <div className="flex flex-col gap-4">
          <div><div className="section-title">Redirect URI</div><CodeBox text={redirectURL} label="Redirect URI" wrap /></div>
          <div><div className="section-title">backend/.env</div><CodeBox text={env} label=".env lines" /></div>
        </div>
      </div>
    </Card>
  )
}

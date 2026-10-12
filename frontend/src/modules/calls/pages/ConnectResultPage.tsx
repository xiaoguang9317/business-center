import { AlertTriangle, CheckCircle2, Clock, Link2Off, XCircle, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { APP_NAME } from '@/app/config'
import { Brand } from '@/core/layout/Brand'

type Status =
  | 'connected' | 'denied' | 'scope' | 'no_refresh' | 'failed' | 'invalid'
  | 'expired' | 'used' | 'not_found' | 'not_configured'

const COPY: Record<Status, { icon: LucideIcon; tone: 'good' | 'bad' | 'warn'; title: (n?: string) => string; body: string }> = {
  connected: { icon: CheckCircle2, tone: 'good', title: (n) => `Thanks${n ? `, ${n}` : ''} — your calendar is connected`, body: 'Your events now appear on the team schedule (read-only). You can close this page.' },
  denied: { icon: XCircle, tone: 'warn', title: () => 'Access was not granted', body: 'You cancelled on Google’s screen. Open the link again whenever you’re ready.' },
  scope: { icon: AlertTriangle, tone: 'warn', title: () => 'Calendar access wasn’t ticked', body: 'On Google’s screen, make sure the box for “See your calendars” is checked. Open the link again to retry.' },
  no_refresh: { icon: AlertTriangle, tone: 'warn', title: () => 'Lasting access wasn’t granted', body: 'Remove Business Center from your account’s connected apps (Google Account → Security → Third-party access, or Microsoft account → Privacy → Apps), then open the link again.' },
  failed: { icon: XCircle, tone: 'bad', title: () => 'Something went wrong', body: 'We couldn’t finish connecting your calendar. Open the link again, or ask the person who invited you for a new one.' },
  invalid: { icon: Link2Off, tone: 'bad', title: () => 'This sign-in attempt expired', body: 'Open the invite link again to start over.' },
  expired: { icon: Clock, tone: 'warn', title: () => 'This link has expired', body: 'Ask the person who invited you for a new link.' },
  used: { icon: CheckCircle2, tone: 'good', title: () => 'This link was already used', body: 'The calendar is connected. If you need to reconnect, ask for a new link.' },
  not_found: { icon: Link2Off, tone: 'bad', title: () => 'Invalid link', body: 'This invite link doesn’t exist. Check that you copied the whole link.' },
  not_configured: { icon: AlertTriangle, tone: 'warn', title: () => 'Calendar connections aren’t set up yet', body: 'An administrator still needs to configure sign-in for this account type. Please try again later.' },
}

/** Google sends people back here after the consent screen. */
export function ConnectResultPage() {
  const [params] = useSearchParams()
  const status = (params.get('status') as Status) || 'failed'
  const mail = params.get('mail')
  const note =
    status === 'connected' && mail === 'granted'
      ? 'Read-only access to your Gmail was granted too.'
      : status === 'connected' && mail === 'declined'
        ? 'Gmail access was not granted — only your calendar is shared. That’s fine; open the link again if you change your mind.'
        : undefined
  return <ResultCard status={COPY[status] ? status : 'failed'} name={params.get('name') ?? undefined} note={note} />
}

export function ResultCard({ status, name, note }: { status: Status; name?: string; note?: string }) {
  const c = COPY[status]
  useEffect(() => {
    document.title = `${c.title(name)} · ${APP_NAME}`
  }, [c, name])
  const color = c.tone === 'good' ? 'bg-good-soft text-good' : c.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad'
  return (
    <div className="connect-page">
      <div className="card connect-card text-center">
        <Brand asLink={false} className="justify-center p-0!" />
        <span className={`mx-auto grid h-16 w-16 place-items-center rounded-2xl ${color}`}><c.icon size={30} /></span>
        <h1>{c.title(name)}</h1>
        <p>{c.body}</p>
        {note && <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px]">{note}</p>}
      </div>
    </div>
  )
}

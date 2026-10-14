import { AlertTriangle, CheckCircle2, Clock, Link2Off, XCircle, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { APP_NAME } from '@/app/config'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { Brand } from '@/core/layout/Brand'
import { useT } from '@/modules/calls/i18n'

type Status =
  | 'connected' | 'denied' | 'scope' | 'no_refresh' | 'failed' | 'invalid'
  | 'expired' | 'used' | 'not_found' | 'not_configured'

/** What a successful connection shared: calendar, mailbox, or (unknown mix) the account. */
type Shared = 'calendar' | 'mail' | 'account'

// texts live in i18n.ts as result.<status>.title / result.<status>.body
const COPY: Record<Status, { icon: LucideIcon; tone: 'good' | 'bad' | 'warn' }> = {
  connected: { icon: CheckCircle2, tone: 'good' },
  denied: { icon: XCircle, tone: 'warn' },
  scope: { icon: AlertTriangle, tone: 'warn' },
  no_refresh: { icon: AlertTriangle, tone: 'warn' },
  failed: { icon: XCircle, tone: 'bad' },
  invalid: { icon: Link2Off, tone: 'bad' },
  expired: { icon: Clock, tone: 'warn' },
  used: { icon: CheckCircle2, tone: 'good' },
  not_found: { icon: Link2Off, tone: 'bad' },
  not_configured: { icon: AlertTriangle, tone: 'warn' },
}

/**
 * Where people land after the consent screen (or the IMAP form):
 * /connect/result?status=&name=&provider=google|microsoft|imap&mail=granted|declined&calendar=declined
 */
export function ConnectResultPage() {
  const t = useT()
  const [params] = useSearchParams()
  const status = (params.get('status') as Status) || 'failed'
  const provider = params.get('provider')
  const mail = params.get('mail')
  const calendarDeclined = params.get('calendar') === 'declined'
  const connected = status === 'connected'

  const shared: Shared = provider === 'imap' || calendarDeclined ? 'mail' : mail === 'granted' ? 'account' : 'calendar'
  const note = !connected
    ? undefined
    : calendarDeclined
      ? t('result.calendarDeclined')
      : provider !== 'imap' && mail === 'granted'
        ? t('result.mailGranted')
        : mail === 'declined'
          ? t('result.mailDeclined')
          : undefined
  return <ResultCard status={COPY[status] ? status : 'failed'} name={params.get('name') ?? undefined} note={note} shared={shared} />
}

export function ResultCard({ status, name, note, shared = 'calendar' }: { status: Status; name?: string; note?: string; shared?: Shared }) {
  const t = useT()
  const c = COPY[status]
  const title =
    status === 'connected'
      ? name ? t(`result.connected.title.${shared}`, { name }) : t(`result.connected.titleAnon.${shared}`)
      : t(`result.${status}.title`)
  const body = status === 'connected' ? t(`result.connected.body.${shared}`, { app: APP_NAME }) : t(`result.${status}.body`)
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`
  }, [title])
  const color = c.tone === 'good' ? 'bg-good-soft text-good' : c.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad'
  return (
    <div className="connect-page">
      <LanguageSwitch className="connect-lang" />
      <div className="card connect-card text-center">
        <Brand asLink={false} className="justify-center p-0!" />
        <span className={`mx-auto grid h-16 w-16 place-items-center rounded-2xl ${color}`}><c.icon size={30} /></span>
        <h1>{title}</h1>
        <p>{body}</p>
        {note && <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px]">{note}</p>}
      </div>
    </div>
  )
}

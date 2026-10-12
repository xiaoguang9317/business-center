import { useQuery } from '@tanstack/react-query'
import { Check, Clock, PhoneCall, X } from 'lucide-react'
import { useEffect } from 'react'
import { useParams } from 'react-router'
import { APP_NAME } from '@/app/config'
import { Brand } from '@/core/layout/Brand'
import { fmtDate } from '@/core/lib/format'
import { Skeleton } from '@/ui/display'
import { inviteInfoQuery } from '@/modules/calls/api'
import { GoogleMark, MicrosoftMark } from '@/modules/calls/components/ProviderMark'
import { ResultCard } from './ConnectResultPage'

/** Public page behind an invite link: explains the access and starts sign-in. */
export function ConnectPage() {
  const { token = '' } = useParams()
  const info = useQuery(inviteInfoQuery(token))

  useEffect(() => {
    document.title = `Connect your calendar · ${APP_NAME}`
  }, [])

  if (info.isPending) {
    return (
      <div className="connect-page">
        <div className="card connect-card"><Skeleton className="h-14! w-14!" /><Skeleton className="w-2/3" /><Skeleton /></div>
      </div>
    )
  }
  const d = info.data
  if (!d || d.status === 'not_found') return <ResultCard status="not_found" />
  if (d.status !== 'valid') return <ResultCard status={d.status} name={d.person_name} />
  const google = !!d.providers?.google
  const microsoft = !!d.providers?.microsoft
  if (!google && !microsoft) return <ResultCard status="not_configured" name={d.person_name} />
  const start = (provider: string) => `/api/calls/oauth/start?token=${encodeURIComponent(token)}&provider=${provider}`

  return (
    <div className="connect-page">
      <div className="card connect-card">
        <Brand asLink={false} className="p-0!" />
        <span className="hero-ico"><PhoneCall size={28} /></span>
        <div>
          <h1>Hi {d.person_name}, connect your calendar</h1>
          <p className="mt-2">
            {d.invited_by ? <><b>{d.invited_by}</b> invited you</> : 'You were invited'} to share your calendar with {APP_NAME}, so interviews can be scheduled around your availability.
          </p>
        </div>
        <div className="access-box">
          <div><Check size={16} className="yes" /> See the events on your calendar (read-only)</div>
          {d.want_mail && google && (
            <div><Check size={16} className="yes" /> <span>Read your Gmail messages (read-only) <span className="text-muted">— Google accounts only; you can untick it on Google’s screen</span></span></div>
          )}
          <div><X size={16} className="no" /> Can’t create, change, delete or send anything</div>
          {!d.want_mail && <div><X size={16} className="no" /> No access to email, contacts or files</div>}
        </div>
        <div className="flex flex-col gap-2.5">
          {google && <a className="btn-google" href={start('google')}><GoogleMark /> Continue with Google</a>}
          {microsoft && <a className="btn-google" href={start('microsoft')}><MicrosoftMark /> Continue with Microsoft <span className="text-[12.5px] font-normal text-muted">(Outlook · Microsoft 365)</span></a>}
        </div>
        {d.want_mail && google && microsoft && <p className="text-[12.5px] text-muted">With a Microsoft account only your calendar is shared.</p>}
        <p className="flex items-center gap-2 text-[12.5px] text-muted">
          <Clock size={13} /> Link valid until {fmtDate(d.expires_at)}. You can remove access anytime in your Google or Microsoft account settings.
        </p>
      </div>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Check, Clock, PhoneCall, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { APP_NAME } from '@/app/config'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { Brand } from '@/core/layout/Brand'
import { fmtDate } from '@/core/lib/format'
import { Button } from '@/ui/Button'
import { Skeleton } from '@/ui/display'
import { connectImap, inviteInfoQuery } from '@/modules/calls/api'
import { ImapForm } from '@/modules/calls/components/ImapForm'
import { GoogleMark, ImapMark, MicrosoftMark } from '@/modules/calls/components/ProviderMark'
import { emptyImapForm, imapLogin } from '@/modules/calls/lib/imap'
import { wantsKey } from '@/modules/calls/lib/providers'
import { useT } from '@/modules/calls/i18n'
import { ResultCard } from './ConnectResultPage'

/** Public page behind an invite link: explains the access and starts sign-in. */
export function ConnectPage() {
  const t = useT()
  const navigate = useNavigate()
  const { token = '' } = useParams()
  const info = useQuery(inviteInfoQuery(token))
  const [imapOpen, setImapOpen] = useState(false)
  const [imap, setImap] = useState(() => emptyImapForm())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const d = info.data
  const what = wantsKey({ calendar: d?.want_calendar ?? true, mail: !!d?.want_mail })

  useEffect(() => {
    document.title = `${t(`connect.docTitle.${what}`)} · ${APP_NAME}`
  }, [t, what])

  if (info.isPending) {
    return (
      <div className="connect-page">
        <LanguageSwitch className="connect-lang" />
        <div className="card connect-card"><Skeleton className="h-14! w-14!" /><Skeleton className="w-2/3" /><Skeleton /></div>
      </div>
    )
  }
  if (!d || d.status === 'not_found') return <ResultCard status="not_found" />
  if (d.status !== 'valid') return <ResultCard status={d.status} name={d.person_name} />
  const wantCalendar = d.want_calendar ?? true
  const wantMail = !!d.want_mail
  const google = !!d.providers?.google
  const microsoft = !!d.providers?.microsoft
  // IMAP needs no sign-in setup, so a mailbox invite always has a way in
  if (!google && !microsoft && !wantMail) return <ResultCard status="not_configured" name={d.person_name} />
  const start = (provider: string) => `/api/calls/oauth/start?token=${encodeURIComponent(token)}&provider=${provider}`

  const submitImap = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await connectImap(token, imapLogin(imap))
      navigate(`/connect/result?${new URLSearchParams({ status: 'connected', name: res.name || d.person_name || '', provider: 'imap' })}`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="connect-page">
      <LanguageSwitch className="connect-lang" />
      <div className="card connect-card">
        <Brand asLink={false} className="p-0!" />
        <span className="hero-ico"><PhoneCall size={28} /></span>
        <div>
          <h1>{t(`connect.hi.${what}`, { name: d.person_name ?? '' })}</h1>
          <p className="mt-2">
            {d.invited_by
              ? t.rich(`connect.invitedBy.${what}`, { b: (s) => <b>{s}</b> }, { by: d.invited_by, app: APP_NAME })
              : t(`connect.invited.${what}`, { app: APP_NAME })}
          </p>
        </div>
        <div className="access-box">
          {wantCalendar && <div><Check size={16} className="yes" /> {t('connect.seeEvents')}</div>}
          {wantMail && <div><Check size={16} className="yes" /> {t('connect.readMail')}</div>}
          <div><X size={16} className="no" /> {t('connect.cant')}</div>
          <div><X size={16} className="no" /> {wantMail ? (wantCalendar ? t('connect.noAccessOther') : t('connect.noAccessCal')) : t('connect.noAccess')}</div>
        </div>

        {!imapOpen ? (
          <div className="flex flex-col gap-2.5">
            {google && <a className="btn-google" href={start('google')}><GoogleMark /> {t('connect.google')}</a>}
            {microsoft && <a className="btn-google" href={start('microsoft')}><MicrosoftMark /> {t('connect.microsoft')} <span className="text-[12.5px] font-normal text-muted">(Outlook · Microsoft 365)</span></a>}
            {wantMail && (
              <button type="button" className="btn-google" onClick={() => setImapOpen(true)}>
                <ImapMark /> {t('connect.imap')} <span className="text-[12.5px] font-normal text-muted">(QQ · 163 · …)</span>
              </button>
            )}
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={submitImap} noValidate>
            <div>
              <h2 className="text-[16px] font-semibold">{t('connect.imapTitle')}</h2>
              <p className="mt-1 text-[13px]">{wantCalendar ? t('connect.imapOnlyMail') : t('connect.imapDesc')}</p>
            </div>
            <ImapForm value={imap} onChange={setImap} busy={busy} />
            {error && <p className="text-[13px] text-bad" role="alert">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" loading={busy} loadingText={t('connect.imapChecking')}>{t('connect.imapSubmit')}</Button>
              <Button variant="ghost" disabled={busy} onClick={() => { setImapOpen(false); setError(null) }}>{t('mailp.back')}</Button>
            </div>
          </form>
        )}

        {wantMail && !imapOpen && <p className="text-[12.5px] text-muted">{t('connect.imapNote')}</p>}
        <p className="flex items-center gap-2 text-[12.5px] text-muted">
          <Clock size={13} /> {t('connect.validUntil', { date: fmtDate(d.expires_at) })}
        </p>
      </div>
    </div>
  )
}

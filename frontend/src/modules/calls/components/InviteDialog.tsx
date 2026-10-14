import { CalendarDays, Copy, Info, Mail } from 'lucide-react'
import { useState } from 'react'
import { useCan } from '@/core/auth/useAuth'
import { fmtDate } from '@/core/lib/format'
import { useCopy } from '@/core/toast/useToast'
import { Button, LinkButton } from '@/ui/Button'
import { CodeBox } from '@/ui/display'
import { CheckCard, Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { useCreateInvite } from '@/modules/calls/api'
import { P } from '@/modules/calls/permissions'
import { useT } from '@/modules/calls/i18n'
import { wantsKey } from '@/modules/calls/lib/providers'
import type { Connection, Invite } from '@/modules/calls/types'

/**
 * Create a connect link; shows it with copy + email buttons once created.
 * `mailOnly` asks for the mailbox alone (Mail page) and hides the choice.
 */
export function InviteDialog({ person, mailOnly, onClose }: { person?: Connection; mailOnly?: boolean; onClose: () => void }) {
  const t = useT()
  const create = useCreateInvite()
  const [name, setName] = useState(person?.person_name ?? '')
  const [email, setEmail] = useState(person?.email ?? '')
  const [calendar, setCalendar] = useState(mailOnly ? false : (person?.calendar ?? true))
  const [mail, setMail] = useState(mailOnly ? true : (person?.mail ?? false))
  const [created, setCreated] = useState<Invite | null>(null)

  if (created) return <InviteLink invite={created} onClose={onClose} />

  return (
    <Modal
      title={person ? t('invite.reconnectTitle', { name: person.person_name }) : mailOnly ? t('invite.mailTitle') : t('common.invitePerson')}
      description={person ? t('invite.reconnectDesc') : mailOnly ? t('invite.mailDesc') : t('invite.newDesc')}
      confirmLabel={t('invite.create')}
      onClose={onClose}
      onConfirm={async () => {
        if (!calendar && !mail) throw new Error(t('invite.chooseOne'))
        const inv = await create.mutateAsync({ person_name: name, email, wants: { calendar, mail } })
        setCreated(inv)
        return false
      }}
    >
      <Field label={t('common.name')} htmlFor="inv-name" hint={t('invite.nameHint')}>
        <input id="inv-name" className="input" maxLength={120} placeholder={t('invite.namePh')} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={<>{t('invite.accountEmail')} <span className="muted">{t('common.optional')}</span></>} htmlFor="inv-email" hint={t('invite.accountEmailHint')}>
        <input id="inv-email" className="input" type="email" maxLength={200} placeholder={t('invite.accountEmailPh')} value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {!mailOnly && (
        <Field label={t('invite.ask')}>
          <div className="flex flex-col gap-2">
            <CheckCard
              checked={calendar}
              onChange={setCalendar}
              title={<span className="inline-flex items-center gap-2"><CalendarDays size={15} /> {t('common.calendar')}</span>}
              description={t('invite.calendarDesc')}
            />
            <CheckCard
              checked={mail}
              onChange={setMail}
              title={<span className="inline-flex items-center gap-2"><Mail size={15} /> {t('invite.mailReadOnly')}</span>}
              description={t('invite.mailDescCard')}
            />
          </div>
        </Field>
      )}
    </Modal>
  )
}

/** The created link, ready to copy or email. */
function InviteLink({ invite, onClose }: { invite: Invite; onClose: () => void }) {
  const t = useT()
  const copy = useCopy()
  const what = t(`invite.what.${wantsKey({ calendar: invite.want_calendar, mail: invite.want_mail })}`)
  const subject = encodeURIComponent(t('invite.mailSubject', { what }))
  const body = encodeURIComponent(t('invite.mailBody', { name: invite.person_name, what, url: invite.url, date: fmtDate(invite.expires_at) }))
  return (
    <Modal
      title={t('invite.linkFor', { name: invite.person_name })}
      description={invite.want_mail ? t('invite.linkDescMail') : t('invite.linkDesc')}
      confirmLabel={t('common.done')}
      onClose={onClose}
      onConfirm={() => {}}
    >
      <CodeBox text={invite.url} label={t('common.inviteLink')} wrap />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => copy(invite.url, t('common.inviteLink'))}><Copy size={15} /> {t('common.copyLink')}</Button>
        {invite.email_hint && <a className="btn" href={`mailto:${invite.email_hint}?subject=${subject}&body=${body}`}><Mail size={15} /> {t('invite.emailIt')}</a>}
      </div>
    </Modal>
  )
}

/** Shown where a sign-in provider is needed but none is set up. */
export function SetupNotice({ text }: { text: string }) {
  const t = useT()
  const can = useCan()
  return (
    <div className="setup-notice">
      <Info size={16} />
      <span className="flex-1">
        {text} {!can(P.Settings) && t('setup.askAdmin')}
      </span>
      {can(P.Settings) && <LinkButton size="sm" to="/calls/integrations">{t('setup.open')}</LinkButton>}
    </div>
  )
}

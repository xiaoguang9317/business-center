import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Clock, ExternalLink, Mail, MapPin, Paperclip, Pencil, User, Video, X } from 'lucide-react'
import { Link } from 'react-router'
import { api } from '@/core/api/client'
import { useCan } from '@/core/auth/useAuth'
import { Button } from '@/ui/Button'
import { Skeleton } from '@/ui/display'
import { Drawer } from '@/ui/Overlay'
import { fmtIn, timeIn, tzAbbr, tzCity } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { P } from '@/modules/calls/permissions'
import { connectionsQuery, mailListQuery } from '@/modules/calls/api'
import type { Interview, ScheduleEvent } from '@/modules/calls/types'
import { mailProviderName, providerName } from '@/modules/calls/lib/providers'
import { intlLocale } from '@/core/i18n/locale'
import { useT } from '@/modules/calls/i18n'
import { InterviewStatusPill, PersonName } from './bits'

const isURL = (s: string) => /^https?:\/\//i.test(s)

/** Read-only details for a calendar event or an interview. */
export function EventDrawer({ event, onClose, onEdit }: { event: ScheduleEvent; onClose: () => void; onEdit: (iv: Interview) => void }) {
  const t = useT()
  const can = useCan()
  const zones = useTzSettings()
  const tz = zones.primary
  const interview = useQuery({
    queryKey: ['calls', 'interview', event.interview_id],
    queryFn: ({ signal }) => api<Interview>(`/api/calls/interviews/${event.interview_id}`, { signal }),
    enabled: event.kind === 'interview' && !!event.interview_id,
  })
  const start = new Date(event.start)
  const end = new Date(event.end)
  const iv = interview.data

  return (
    <Drawer onClose={onClose} label={event.title}>
      <div className="drawer-head">
        <div className="min-w-0">
          <div className="text-xs text-muted">{event.kind === 'interview' ? t('common.interview') : t('drawer.calendarEvent')}</div>
          <h3 className="mt-0.5 truncate text-[17px]">{event.title}</h3>
        </div>
        <div className="flex items-center gap-2">
          {event.status && <InterviewStatusPill status={event.status} />}
          <Button variant="ghost" icon aria-label={t('common.close')} onClick={onClose}><X size={18} /></Button>
        </div>
      </div>
      <div className="drawer-body">
        <dl className="dl">
          <dt className="flex items-center gap-2"><CalendarDays size={15} /> {t('common.date')}</dt>
          <dd>{event.all_day ? t('common.allDay') : fmtIn(start, tz, { weekday: 'long', month: 'long', day: 'numeric' })}</dd>
          {!event.all_day && (
            <>
              <dt className="flex items-center gap-2"><Clock size={15} /> {t('common.time')}</dt>
              <dd>
                {timeIn(start, tz)} – {timeIn(end, tz)} <span className="muted">{tzAbbr(tz, start)}</span>
                {zones.extra.map((z) => (
                  <div key={z.tz} className="text-[12.5px] text-muted">
                    {timeIn(start, z.tz)} – {timeIn(end, z.tz)} {z.label || tzCity(z.tz)}
                    {fmtIn(start, z.tz, { weekday: 'short' }) !== fmtIn(start, tz, { weekday: 'short' }) && ` (${fmtIn(start, z.tz, { weekday: 'short' })})`}
                  </div>
                ))}
              </dd>
            </>
          )}
          <dt className="flex items-center gap-2"><User size={15} /> {event.kind === 'interview' ? t('common.interviewer') : t('common.calendar')}</dt>
          <dd><PersonName name={event.person} color={event.color} /></dd>
          {event.location && (
            <>
              <dt className="flex items-center gap-2"><MapPin size={15} /> {t('common.location')}</dt>
              <dd>{isURL(event.location) ? <a href={event.location} target="_blank" rel="noreferrer">{event.location}</a> : event.location}</dd>
            </>
          )}
          {event.kind === 'interview' && (
            iv ? (
              <>
                <dt className="flex items-center gap-2"><User size={15} /> {t('common.candidate')}</dt>
                <dd>{iv.candidate_name}</dd>
                {iv.candidate_email && <><dt className="flex items-center gap-2"><Mail size={15} /> {t('common.email')}</dt><dd><a href={`mailto:${iv.candidate_email}`}>{iv.candidate_email}</a></dd></>}
                {iv.notes && <><dt>{t('common.notes')}</dt><dd className="whitespace-pre-wrap">{iv.notes}</dd></>}
                <dt>{t('drawer.addedBy')}</dt><dd>{iv.created_by || '—'}</dd>
              </>
            ) : (
              <><dt /><dd><Skeleton className="w-2/3" /></dd></>
            )
          )}
        </dl>
        {iv?.candidate_email && iv.connection_id && can(P.Mail) && <CandidateEmails connectionId={iv.connection_id} email={iv.candidate_email} />}
        {event.kind === 'calendar' && (
          <p className="text-[12.5px] text-muted">{t('drawer.readOnlyNote', { person: event.person, provider: providerName(event.provider) })}</p>
        )}
      </div>
      <div className="drawer-foot">
        <span className="flex gap-2">
          {event.meeting_url && <a className="btn" href={event.meeting_url} target="_blank" rel="noreferrer"><Video size={15} /> {t('drawer.joinMeeting')}</a>}
          {event.link && <a className="btn" href={event.link} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t('drawer.openIn', { provider: providerName(event.provider) })}</a>}
          {event.kind === 'interview' && isURL(event.location) && <a className="btn" href={event.location} target="_blank" rel="noreferrer"><Video size={15} /> {t('drawer.join')}</a>}
        </span>
        {event.kind === 'interview' && iv && can(P.Manage) && (
          <Button variant="primary" onClick={() => onEdit(iv)}><Pencil size={15} /> {t('common.edit')}</Button>
        )}
      </div>
    </Drawer>
  )
}

/** Latest emails between the candidate and the interviewer (their Gmail, Outlook or IMAP mailbox, read-only). */
function CandidateEmails({ connectionId, email }: { connectionId: string; email: string }) {
  const t = useT()
  const people = useQuery(connectionsQuery)
  const box = people.data?.find((c) => c.id === connectionId)
  const q = `from:${email} OR to:${email}`
  const list = useQuery({ ...mailListQuery(connectionId, q), enabled: !!box?.mail })
  if (!box?.mail) return null
  const mailLink = (msg?: string) => `/calls/mail?${new URLSearchParams({ box: connectionId, q, ...(msg ? { msg } : {}) })}`
  return (
    <div>
      <div className="section-title">
        {t('drawer.emailsWith')} <Link to={mailLink()} className="text-[12px] font-medium normal-case tracking-normal">{t('drawer.openInMail')}</Link>
      </div>
      {list.error ? (
        <p className="text-[13px] text-bad">{list.error.message}</p>
      ) : !list.data ? (
        <Skeleton className="h-12!" />
      ) : list.data.messages.length === 0 ? (
        <p className="text-[13px] text-muted">{t('drawer.noEmails', { email, person: box.person_name, mailbox: mailProviderName(box.provider) })}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {list.data.messages.slice(0, 5).map((m) => (
            <Link key={m.id} to={mailLink(m.id)} className="mail-mini">
              <b>{m.attachments && <Paperclip size={12} />}{m.subject || t('common.noSubject')}</b>
              <span>{new Date(m.date).toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric' })} · {m.snippet}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

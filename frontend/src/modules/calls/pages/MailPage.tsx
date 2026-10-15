import { localizeServerError } from '@/core/i18n/serverErrors'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Inbox, Mail, MailPlus, Paperclip, Search, Send, Trash2 } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth, useCan } from '@/core/auth/useAuth'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { cn } from '@/core/lib/cn'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { CheckCard, Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { configQuery, connectSelf, connectionsQuery, mailListQuery, useAddImap, useDeleteConnection } from '@/modules/calls/api'
import { ImapForm } from '@/modules/calls/components/ImapForm'
import { InviteDialog, SetupNotice } from '@/modules/calls/components/InviteDialog'
import { MailReader } from '@/modules/calls/components/MailReader'
import { GoogleMark, ImapMark, MicrosoftMark, ProviderMark } from '@/modules/calls/components/ProviderMark'
import { emptyImapForm, imapLogin } from '@/modules/calls/lib/imap'
import { personColor } from '@/modules/calls/lib/people'
import { mailProviderName } from '@/modules/calls/lib/providers'
import { fmtIn, civilOf, sameC } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { P } from '@/modules/calls/permissions'
import { useT } from '@/modules/calls/i18n'
import type { Connection, ConnectionProvider } from '@/modules/calls/types'

/** "Jane Doe <jane@x.com>" → "Jane Doe" */
const displayName = (from: string) => from.replace(/<[^>]*>/, '').replace(/"/g, '').trim() || from

/** Read-only mail (Gmail, Outlook or IMAP) for mailboxes shared with Business Center. */
export function MailPage() {
  const t = useT()
  const can = useCan()
  const tz = useTzSettings().primary
  const [params, setParams] = useSearchParams()
  const people = useQuery(connectionsQuery)
  useQuery(configQuery) // warm it for the "Add mailbox" dialog
  const boxes = (people.data ?? []).filter((c) => c.mail)
  const box = boxes.find((b) => b.id === params.get('box')) ?? boxes[0]
  const q = params.get('q') ?? ''
  const open = params.get('msg')
  const [search, setSearch] = useState(q)
  const [pages, setPages] = useState<string[]>(['']) // page tokens: "load more" appends
  const [now] = useState(() => new Date())
  const [adding, setAdding] = useSearchFlag('add')
  const [removing, setRemoving] = useState<Connection | null>(null)
  const canAdd = can(P.Connections)

  const set = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const n = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      return n
    }, { replace: true })

  const selectBox = (id: string | null) => {
    setPages([''])
    set({ box: id, msg: null })
  }

  const header = (
    <PageHeader
      title={t('nav.mail')}
      subtitle={t('mailp.subtitle')}
      actions={canAdd && <Button variant="primary" onClick={() => setAdding(true)}><MailPlus size={15} /> {t('mailp.add')}</Button>}
    />
  )
  const dialogs = (
    <>
      {adding && <AddMailboxDialog onClose={() => setAdding(false)} onAdded={(c) => selectBox(c.id)} />}
      {removing && <RemoveMailbox connection={removing} onClose={() => setRemoving(null)} onRemoved={() => selectBox(null)} />}
    </>
  )

  if (people.data && boxes.length === 0) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Inbox}
            title={t('mailp.noBoxes')}
            action={canAdd && <Button variant="primary" onClick={() => setAdding(true)}><MailPlus size={15} /> {t('mailp.add')}</Button>}
          >
            {t('mailp.noBoxesBody')}
          </EmptyState>
        </Card>
        {dialogs}
      </>
    )
  }

  const prov = box?.provider ?? 'google'
  return (
    <>
      {header}
      <Card className={cn('mail-shell', open && 'reading')}>
        <aside className="mail-side">
          <div className="mail-boxes" role="tablist" aria-label={t('mailp.mailboxes')}>
            {!people.data && <Skeleton className="h-8!" />}
            {boxes.map((b) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={b.id === box?.id}
                className={cn('person-chip', b.status === 'error' && 'error')}
                aria-pressed={b.id === box?.id}
                style={{ '--c': personColor(b.color) } as CSSProperties}
                onClick={() => selectBox(b.id)}
                title={b.status === 'error' ? localizeServerError(b.last_error) : [b.email, b.provider === 'imap' ? b.server : mailProviderName(b.provider)].filter(Boolean).join(' · ')}
              >
                <span className="pdot" /> {b.person_name} <ProviderMark provider={b.provider} size={13} />
              </button>
            ))}
          </div>
          {box && (
            <div className="mail-boxbar">
              <ProviderMark provider={box.provider} size={15} />
              <span className="min-w-0 flex-1 truncate">
                {box.email || box.person_name} <span className="muted">· {box.provider === 'imap' ? box.server : mailProviderName(box.provider)}</span>
              </span>
              {canAdd && (
                <Button size="sm" variant="ghost" icon aria-label={t('rmbox.aria', { name: box.person_name })} title={t('rmbox.action')} onClick={() => setRemoving(box)}>
                  <Trash2 size={14} />
                </Button>
              )}
            </div>
          )}
          <form
            className="mail-search"
            onSubmit={(e) => {
              e.preventDefault()
              setPages([''])
              set({ q: search.trim() || null, msg: null })
            }}
          >
            <div className="input-icon">
              <Search size={15} />
              <input
                id="search"
                className="input"
                type="search"
                placeholder={t(`mailp.searchPh.${prov}`)}
                aria-describedby="mail-search-hint"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <p id="mail-search-hint">{t(`mailp.searchHint.${prov}`)}</p>
          </form>
          <div className="mail-list">
            {box && pages.map((token, i) => (
              <MailListPage
                key={`${box.id}-${q}-${token}`}
                boxId={box.id}
                q={q}
                page={token}
                last={i === pages.length - 1}
                openId={open}
                onOpen={(id) => set({ box: box.id, msg: id })}
                onMore={(next) => setPages((p) => [...p, next])}
                tz={tz}
                now={now}
              />
            ))}
          </div>
        </aside>
        <section className="mail-main">
          {open && box ? (
            <>
              <Button size="sm" variant="ghost" className="mail-back" onClick={() => set({ msg: null })}><ArrowLeft size={15} /> {t('mailp.back')}</Button>
              <MailReader key={open} connectionId={box.id} messageId={open} />
            </>
          ) : (
            <EmptyState icon={Mail} title={t('mailp.select')}>{box ? `${box.person_name} · ${box.email}` : ''}</EmptyState>
          )}
        </section>
      </Card>
      {dialogs}
    </>
  )
}

function MailListPage({ boxId, q, page, last, openId, onOpen, onMore, tz, now }: {
  boxId: string
  q: string
  page: string
  last: boolean
  openId: string | null
  onOpen: (id: string) => void
  onMore: (next: string) => void
  tz: string
  now: Date
}) {
  const t = useT()
  const list = useQuery(mailListQuery(boxId, q, page))
  if (list.error) return <EmptyState icon={AlertTriangle} title={t('mailp.loadFailed')} className="py-8!">{list.error.message}</EmptyState>
  if (!list.data) return <div className="flex flex-col gap-3 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10!" />)}</div>
  const today = civilOf(now, tz)
  if (!list.data.messages.length && page === '') return <div className="agenda-empty">{q ? t('mailp.noMatch') : t('mailp.emptyBox')}</div>
  return (
    <>
      {list.data.messages.map((m) => {
        const d = new Date(m.date)
        const when = sameC(civilOf(d, tz), today) ? fmtIn(d, tz, { hour: 'numeric', minute: '2-digit' }) : fmtIn(d, tz, { month: 'short', day: 'numeric' })
        return (
          <button key={m.id} type="button" className={cn('mail-item', m.unread && 'unread', openId === m.id && 'active')} onClick={() => onOpen(m.id)}>
            <span className="row1"><b>{displayName(m.from)}</b><time>{when}</time></span>
            <span className="subj">{m.attachments && <Paperclip size={12} />}{m.subject || t('common.noSubject')}</span>
            <span className="snip">{m.snippet}</span>
          </button>
        )
      })}
      {last && list.data.next_page && (
        <div className="p-3 text-center"><Button size="sm" onClick={() => onMore(list.data.next_page)}>{t('mailp.more')}</Button></div>
      )}
    </>
  )
}

/** Add a mailbox: Gmail or Outlook through sign-in (own or by invite), or any other one over IMAP. */
function AddMailboxDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (c: Connection) => void }) {
  const t = useT()
  const can = useCan()
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useAuth()
  const config = useQuery(configQuery)
  const addImap = useAddImap()
  const providers = config.data?.providers ?? { google: false, microsoft: false }
  const [kind, setKind] = useState<ConnectionProvider>(!config.data || providers.google ? 'google' : providers.microsoft ? 'microsoft' : 'imap')
  const [who, setWho] = useState<'self' | 'other'>('self')
  const [imap, setImap] = useState(() => emptyImapForm())
  const [inviting, setInviting] = useState(false)

  if (inviting) return <InviteDialog mailOnly onClose={onClose} />

  const oauth = kind !== 'imap'
  const enabled = oauth && providers[kind]
  const product = kind === 'microsoft' ? 'Outlook' : 'Gmail'
  const confirmLabel = !oauth
    ? t('addbox.testAdd')
    : !enabled
      ? can(P.Settings) ? t('setup.open') : t('common.close')
      : who === 'self' ? t('addbox.signIn') : t('addbox.next')

  return (
    <Modal
      title={t('mailp.add')}
      description={t('addbox.desc')}
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={async () => {
        if (kind === 'imap') {
          const c = await addImap.mutateAsync({ ...imapLogin(imap), person_name: imap.person_name.trim() })
          toast(t('addbox.added', { name: c.person_name }))
          onAdded(c)
          return
        }
        if (!enabled) {
          if (!can(P.Settings)) return
          navigate('/calls/integrations') // the page (and this dialog) unmounts
          return false
        }
        if (who === 'other') {
          setInviting(true)
          return false
        }
        const { url } = await connectSelf(user?.name || user?.username || '', kind, { calendar: false, mail: true })
        window.location.assign(url)
        return false
      }}
    >
      <Field label={t('addbox.kind')}>
        <div className="addbox-kinds">
          <CheckCard checked={kind === 'google'} onChange={() => setKind('google')} title={<span className="inline-flex items-center gap-2"><GoogleMark size={15} /> Gmail</span>} description={t('addbox.gmailDesc')} />
          <CheckCard checked={kind === 'microsoft'} onChange={() => setKind('microsoft')} title={<span className="inline-flex items-center gap-2"><MicrosoftMark size={15} /> {t('addbox.outlook')}</span>} description={t('addbox.outlookDesc')} />
          <CheckCard checked={kind === 'imap'} onChange={() => setKind('imap')} title={<span className="inline-flex items-center gap-2"><ImapMark size={15} /> {t('addbox.imap')}</span>} description={t('addbox.imapDesc')} />
        </div>
      </Field>

      {oauth && !enabled && <SetupNotice text={t('setup.noneMail', { provider: kind === 'microsoft' ? 'Microsoft' : 'Google' })} />}
      {oauth && enabled && (
        <Field label={t('addbox.whose')}>
          <div className="flex flex-col gap-2">
            <CheckCard checked={who === 'self'} onChange={() => setWho('self')} title={t('addbox.mine')} description={t('addbox.mineDesc', { product })} />
            <CheckCard checked={who === 'other'} onChange={() => setWho('other')} title={t('addbox.other')} description={t('addbox.otherDesc', { product })} />
          </div>
        </Field>
      )}
      {!oauth && (
        <>
          <ImapForm value={imap} onChange={setImap} withName busy={addImap.isPending} />
          <div className="setup-notice">
            <Send size={16} />
            <span className="flex-1">{t('addbox.inviteInstead')}</span>
            <Button size="sm" onClick={() => setInviting(true)} disabled={addImap.isPending}>{t('addbox.inviteBtn')}</Button>
          </div>
        </>
      )}
    </Modal>
  )
}

function RemoveMailbox({ connection, onClose, onRemoved }: { connection: Connection; onClose: () => void; onRemoved: () => void }) {
  const t = useT()
  const del = useDeleteConnection()
  const toast = useToast()
  return (
    <Modal
      title={t('rmbox.title', { name: connection.person_name })}
      description={connection.calendar ? t('rmbox.descCal') : connection.provider === 'imap' ? t('rmbox.descImap') : t('rmbox.desc')}
      confirmLabel={t('rmbox.action')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(connection.id)
        toast(t('rmbox.toast', { name: connection.person_name }))
        onRemoved()
      }}
    />
  )
}

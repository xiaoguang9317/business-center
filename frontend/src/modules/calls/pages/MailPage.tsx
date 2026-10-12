import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Inbox, Mail, Paperclip, Search, UserPlus } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { PageHeader } from '@/core/layout/PageHeader'
import { cn } from '@/core/lib/cn'
import { Button, LinkButton } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { connectionsQuery, mailListQuery } from '@/modules/calls/api'
import { MailReader } from '@/modules/calls/components/MailReader'
import { personColor } from '@/modules/calls/lib/people'
import { fmtIn, civilOf, sameC } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { P } from '@/modules/calls/permissions'

/** "Jane Doe <jane@x.com>" → "Jane Doe" */
const displayName = (from: string) => from.replace(/<[^>]*>/, '').replace(/"/g, '').trim() || from

/** Read-only Gmail for people who granted mail access. */
export function MailPage() {
  const can = useCan()
  const tz = useTzSettings().primary
  const [params, setParams] = useSearchParams()
  const people = useQuery(connectionsQuery)
  const boxes = (people.data ?? []).filter((c) => c.provider === 'google' && c.mail)
  const box = boxes.find((b) => b.id === params.get('box')) ?? boxes[0]
  const q = params.get('q') ?? ''
  const open = params.get('msg')
  const [search, setSearch] = useState(q)
  const [pages, setPages] = useState<string[]>(['']) // page tokens: "load more" appends
  const [now] = useState(() => new Date())

  const set = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const n = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      return n
    }, { replace: true })

  const header = <PageHeader title="Mail" subtitle="Read-only Gmail of people who chose to share it. Opening a message is logged." />

  if (people.data && boxes.length === 0) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Inbox}
            title="No mailboxes shared yet"
            action={can(P.Connections) && <LinkButton to="/calls/calendars?invite=1" variant="primary"><UserPlus size={15} /> Invite with Gmail access</LinkButton>}
          >
            When you invite someone, tick “Also request read-only Gmail access”. If they approve, their mailbox appears here.
          </EmptyState>
        </Card>
      </>
    )
  }

  return (
    <>
      {header}
      <Card className={cn('mail-shell', open && 'reading')}>
        <aside className="mail-side">
          <div className="mail-boxes" role="tablist" aria-label="Mailboxes">
            {!people.data && <Skeleton className="h-8!" />}
            {boxes.map((b) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={b.id === box?.id}
                className="person-chip"
                aria-pressed={b.id === box?.id}
                style={{ '--c': personColor(b.color) } as CSSProperties}
                onClick={() => {
                  setPages([''])
                  set({ box: b.id, msg: null })
                }}
                title={b.email}
              >
                <span className="pdot" /> {b.person_name}
              </button>
            ))}
          </div>
          <form
            className="input-icon m-3"
            onSubmit={(e) => {
              e.preventDefault()
              setPages([''])
              set({ q: search.trim() || null, msg: null })
            }}
          >
            <Search size={15} />
            <input id="search" className="input" type="search" placeholder="Search mail, e.g. from:jane@acme.com" value={search} onChange={(e) => setSearch(e.target.value)} />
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
              <Button size="sm" variant="ghost" className="mail-back" onClick={() => set({ msg: null })}><ArrowLeft size={15} /> Back</Button>
              <MailReader key={open} connectionId={box.id} messageId={open} />
            </>
          ) : (
            <EmptyState icon={Mail} title="Select an email">{box ? `${box.person_name} · ${box.email}` : ''}</EmptyState>
          )}
        </section>
      </Card>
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
  const list = useQuery(mailListQuery(boxId, q, page))
  if (list.error) return <EmptyState icon={AlertTriangle} title="Couldn’t load mail" className="py-8!">{list.error.message}</EmptyState>
  if (!list.data) return <div className="flex flex-col gap-3 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10!" />)}</div>
  const today = civilOf(now, tz)
  if (!list.data.messages.length && page === '') return <div className="agenda-empty">{q ? 'No emails match this search.' : 'This mailbox is empty.'}</div>
  return (
    <>
      {list.data.messages.map((m) => {
        const d = new Date(m.date)
        const when = sameC(civilOf(d, tz), today) ? fmtIn(d, tz, { hour: 'numeric', minute: '2-digit' }) : fmtIn(d, tz, { month: 'short', day: 'numeric' })
        return (
          <button key={m.id} type="button" className={cn('mail-item', m.unread && 'unread', openId === m.id && 'active')} onClick={() => onOpen(m.id)}>
            <span className="row1"><b>{displayName(m.from)}</b><time>{when}</time></span>
            <span className="subj">{m.attachments && <Paperclip size={12} />}{m.subject || '(no subject)'}</span>
            <span className="snip">{m.snippet}</span>
          </button>
        )
      })}
      {last && list.data.next_page && (
        <div className="p-3 text-center"><Button size="sm" onClick={() => onMore(list.data.next_page)}>Load more</Button></div>
      )}
    </>
  )
}

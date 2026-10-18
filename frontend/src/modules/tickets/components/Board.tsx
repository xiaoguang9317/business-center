import { Check, CircleDashed, Loader, Play, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type DragEvent } from 'react'
import { cn } from '@/core/lib/cn'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Modal } from '@/ui/Overlay'
import { useDeleteTicket, useSetStatus } from '@/modules/tickets/api'
import { TicketForm } from '@/modules/tickets/components/TicketForm'
import { useT } from '@/modules/tickets/i18n'
import { STATUSES } from '@/modules/tickets/lib/period'
import type { Status, Ticket } from '@/modules/tickets/types'
import { imageUrl } from '@/core/lib/images'
import { ImageViewer } from '@/ui/ImageViewer'

const ICON = { todo: CircleDashed, doing: Loader, done: Check }
const RANK = { high: 0, medium: 1, low: 2 }

/**
 * The period's tickets in three columns. A card's round button moves it on
 * (To do → In progress → Done → back to To do); cards can also be dragged
 * between columns. Clicking a card opens it.
 */
export function Board({ tickets }: { tickets: Ticket[] }) {
  const t = useT()
  const toast = useToast()
  const setStatus = useSetStatus()
  const del = useDeleteTicket()
  const [open, setOpen] = useState<Ticket | null>(null)
  const [deleting, setDeleting] = useState<Ticket | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<Status | null>(null)
  const [viewing, setViewing] = useState<{ ids: string[]; i: number } | null>(null)

  const move = (tk: Ticket, status: Status) => {
    if (tk.status === status) return
    setStatus.mutate({ ...tk, status }, { onError: (e) => toast(e.message, 'err') })
  }
  const next: Record<Status, Status> = { todo: 'doing', doing: 'done', done: 'todo' }

  const onDrop = (e: DragEvent, status: Status) => {
    e.preventDefault()
    setOver(null)
    const tk = tickets.find((x) => x.id === e.dataTransfer.getData('text/plain'))
    if (tk) move(tk, status)
  }

  return (
    <>
      <div className="tk-board">
        {STATUSES.map((status) => {
          const Icon = ICON[status]
          // open work by priority; done by when it was finished
          const col = tickets
            .filter((x) => x.status === status)
            .sort((a, b) => (status === 'done' ? (b.done_at ?? '').localeCompare(a.done_at ?? '') : RANK[a.priority] - RANK[b.priority]))
          return (
            <section
              key={status}
              className={cn('tk-col', `is-${status}`, over === status && dragId && 'drop')}
              aria-label={t(`status.${status}`)}
              onDragOver={(e) => {
                if (!dragId) return
                e.preventDefault()
                setOver(status)
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
              onDrop={(e) => onDrop(e, status)}
            >
              <header className="tk-col-head">
                <Icon size={15} />
                <span>{t(`status.${status}`)}</span>
                <b>{col.length}</b>
              </header>
              <ul className="tk-cards">
                {col.map((tk) => (
                  <li
                    key={tk.id}
                    className={cn('tk-card', `pr-${tk.priority}`, dragId === tk.id && 'dragging')}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', tk.id)
                      e.dataTransfer.effectAllowed = 'move'
                      setDragId(tk.id)
                    }}
                    onDragEnd={() => {
                      setDragId(null)
                      setOver(null)
                    }}
                  >
                    <button
                      type="button"
                      className={cn('tk-step', `to-${next[tk.status]}`)}
                      aria-label={t(`step.${tk.status}`)}
                      title={t(`step.${tk.status}`)}
                      onClick={() => move(tk, next[tk.status])}
                    >
                      {tk.status === 'todo' ? <Play size={11} fill="currentColor" /> : tk.status === 'doing' ? <Check size={13} strokeWidth={3} /> : <RotateCcw size={12} />}
                    </button>
                    <button type="button" className="tk-card-body" onClick={() => setOpen(tk)}>
                      <span className="tk-card-title">{tk.title}</span>
                      {tk.notes && <span className="tk-card-notes">{tk.notes}</span>}
                      {tk.image_ids.length > 0 && (
                        <span className="tk-card-imgs">
                          {tk.image_ids.slice(0, 3).map((id, i) => (
                            <span
                              key={id}
                              role="button"
                              tabIndex={0}
                              className="tk-card-img"
                              onClick={(e) => { e.stopPropagation(); setViewing({ ids: tk.image_ids, i }) }}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setViewing({ ids: tk.image_ids, i }) } }}
                            >
                              <img src={imageUrl(id)} alt="" loading="lazy" />
                              {i === 2 && tk.image_ids.length > 3 && <b>+{tk.image_ids.length - 3}</b>}
                            </span>
                          ))}
                        </span>
                      )}
                      <span className="tk-card-meta">
                        <span className={cn('tk-prio', tk.priority)}>{t(`priority.${tk.priority}`)}</span>
                        {tk.tag && <span className="tk-tag">{tk.tag}</span>}
                      </span>
                    </button>
                    <Button variant="ghost" size="sm" icon className="tk-card-del" aria-label={t('common.delete')} title={t('common.delete')} onClick={() => setDeleting(tk)}>
                      <Trash2 size={13} />
                    </Button>
                  </li>
                ))}
                {!col.length && <li className="tk-empty-col">{t(`empty.${status}`)}</li>}
              </ul>
            </section>
          )
        })}
      </div>

      {viewing && <ImageViewer ids={viewing.ids} start={viewing.i} onClose={() => setViewing(null)} />}
      {open && <TicketForm ticket={open} period={open.period} start={open.period_start} onClose={() => setOpen(null)} />}
      {deleting && (
        <Modal
          title={t('del.title')}
          description={t('del.desc', { title: deleting.title })}
          confirmLabel={t('common.delete')}
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await del.mutateAsync(deleting.id)
            toast(t('del.done'))
          }}
        />
      )}
    </>
  )
}

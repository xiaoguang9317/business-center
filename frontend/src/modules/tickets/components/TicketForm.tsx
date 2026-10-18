import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '@/core/toast/useToast'
import { Field, Segmented } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { tagsQuery, useSaveTicket } from '@/modules/tickets/api'
import { useT } from '@/modules/tickets/i18n'
import { PERIODS, PRIORITIES, STATUSES, periodLabel, startISO } from '@/modules/tickets/lib/period'
import type { Period, Priority, Status, Ticket } from '@/modules/tickets/types'
import { ImagePlus, X } from 'lucide-react'
import { api } from '@/core/api/client'
import { cn } from '@/core/lib/cn'
import { IMAGE_ACCEPT, imageProblem, imageUrl } from '@/core/lib/images'
import { ImageViewer } from '@/ui/ImageViewer'

/**
 * Create or edit a ticket. The date picks the period: any day in it works
 * (a weekly ticket on Thursday lands in that Monday's week).
 */
export function TicketForm({ ticket: tk, period: p0, start: s0, onClose }: { ticket?: Ticket; period: Period; start: string; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const save = useSaveTicket()
  const tags = useQuery(tagsQuery)
  const [title, setTitle] = useState(tk?.title ?? '')
  const [notes, setNotes] = useState(tk?.notes ?? '')
  const [period, setPeriod] = useState<Period>(tk?.period ?? p0)
  const [date, setDate] = useState(tk?.period_start ?? s0)
  const [status, setStatus] = useState<Status>(tk?.status ?? 'todo')
  const [priority, setPriority] = useState<Priority>(tk?.priority ?? 'medium')
  const [tag, setTag] = useState(tk?.tag ?? '')
  const [touched, setTouched] = useState(false)
  const qc = useQueryClient()
  const [images, setImages] = useState<string[]>(tk?.image_ids ?? [])
  const [pending, setPending] = useState<File[]>([])
  const [imgBusy, setImgBusy] = useState(false)
  const [imgError, setImgError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const room = MAX_IMAGES - images.length - pending.length
  const addImages = async (files: File[]) => {
    setImgError(null)
    const ok: File[] = []
    for (const f of files.slice(0, Math.max(0, room))) {
      const problem = imageProblem(f)
      if (problem) setImgError(problem)
      else ok.push(f)
    }
    if (files.length > room) setImgError(t('img.tooMany', { n: MAX_IMAGES }))
    if (!ok.length) return
    if (!tk) return setPending((x) => [...x, ...ok])
    setImgBusy(true)
    try {
      for (const f of ok) setImages((await api<Ticket>(`/api/tickets/${tk.id}/images`, { method: 'POST', body: f })).image_ids)
      await qc.invalidateQueries({ queryKey: ['tickets'] })
    } catch (e) {
      setImgError((e as Error).message)
    } finally {
      setImgBusy(false)
    }
  }
  const removeImage = async (id: string) => {
    if (!tk) return
    setImgBusy(true)
    try {
      setImages((await api<Ticket>(`/api/tickets/${tk.id}/images/${id}`, { method: 'DELETE' })).image_ids)
      await qc.invalidateQueries({ queryKey: ['tickets'] })
    } catch (e) {
      setImgError((e as Error).message)
    } finally {
      setImgBusy(false)
    }
  }
  const start = startISO(period, date)

  return (
    <Modal
      title={tk ? t('form.editTitle') : t('form.newTitle')}
      confirmLabel={tk ? t('common.save') : t('common.add')}
      onClose={onClose}
      onConfirm={async () => {
        setTouched(true)
        if (!title.trim()) return false
        const saved = await save.mutateAsync({ id: tk?.id, period, period_start: start, title: title.trim(), notes: notes.trim(), status, priority, tag: tag.trim() })
        // images picked for a new ticket go up once it exists
        for (const f of tk ? [] : pending) {
          await api<Ticket>(`/api/tickets/${saved.id}/images`, { method: 'POST', body: f }).catch((e: Error) => toast(e.message, 'err'))
        }
        if (!tk && pending.length) await qc.invalidateQueries({ queryKey: ['tickets'] })
        toast(tk ? t('form.saved') : t('form.created', { when: periodLabel(period, start) }))
      }}
    >
      <Field label={t('form.title')} htmlFor="tk-title" error={touched && !title.trim() ? t('form.titleRequired') : null}>
        <input id="tk-title" className="input" maxLength={200} placeholder={t('form.titlePh')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      </Field>
      <Field label={t('form.period')}>
        <Segmented<Period> label={t('form.period')} className="tk-seg-full" options={PERIODS.map((x) => ({ value: x, label: t(`period.${x}`) }))} value={period} onChange={setPeriod} />
      </Field>
      <Field label={t('form.when')} htmlFor="tk-date" hint={t('form.whenHint', { when: periodLabel(period, start, { relative: false }) })}>
        <input id="tk-date" className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </Field>
      <Field label={t('form.status')}>
        <Segmented<Status> label={t('form.status')} className="tk-seg-full" options={STATUSES.map((x) => ({ value: x, label: t(`status.${x}`) }))} value={status} onChange={setStatus} />
      </Field>
      <Field label={t('form.priority')}>
        <Segmented<Priority> label={t('form.priority')} className="tk-seg-full" options={PRIORITIES.map((x) => ({ value: x, label: t(`priority.${x}`) }))} value={priority} onChange={setPriority} />
      </Field>
      <Field label={<>{t('form.tag')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor="tk-tag">
        <input id="tk-tag" className="input" list="tk-tags" maxLength={40} placeholder={t('form.tagPh')} value={tag} onChange={(e) => setTag(e.target.value)} />
        <datalist id="tk-tags">{tags.data?.map((x) => <option key={x} value={x} />)}</datalist>
      </Field>
      <Field label={<>{t('form.notes')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor="tk-notes">
        <textarea id="tk-notes" className="textarea" rows={3} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Field label={<>{t('img.label')} <span className="muted font-normal">{t('common.optional')}</span></>} hint={imgError ? undefined : t('img.hint', { n: MAX_IMAGES })} error={imgError}>
        <div
          className={cn('tk-imgs', imgBusy && 'is-busy')}
          onPaste={(e) => {
            const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'))
            if (files.length) {
              e.preventDefault()
              void addImages(files)
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void addImages([...e.dataTransfer.files])
          }}
        >
          {images.map((id, i) => (
            <span key={id} className="tk-img">
              <button type="button" className="tk-img-open" onClick={() => setViewing(i)} aria-label={t('img.open')}><img src={imageUrl(id)} alt="" loading="lazy" /></button>
              <button type="button" className="tk-img-del" disabled={imgBusy} onClick={() => removeImage(id)} aria-label={t('img.remove')} title={t('img.remove')}><X size={12} /></button>
            </span>
          ))}
          {pending.map((f, i) => (
            <span key={`p${i}`} className="tk-img">
              <PendingThumb file={f} />
              <button type="button" className="tk-img-del" onClick={() => setPending((x) => x.filter((_, j) => j !== i))} aria-label={t('img.remove')} title={t('img.remove')}><X size={12} /></button>
            </span>
          ))}
          {room > 0 && (
            <label className="tk-img-add" title={t('img.add')}>
              {imgBusy ? <span className="spinner h-4! w-4!" /> : <ImagePlus size={18} />}
              <span>{t('img.add')}</span>
              <input type="file" accept={IMAGE_ACCEPT} multiple hidden disabled={imgBusy} onChange={(e) => { void addImages([...(e.target.files ?? [])]); e.target.value = '' }} />
            </label>
          )}
        </div>
      </Field>
      {viewing !== null && <ImageViewer ids={images} start={viewing} onClose={() => setViewing(null)} />}
    </Modal>
  )
}

const MAX_IMAGES = 8

/** A picked (not yet uploaded) image. */
function PendingThumb({ file }: { file: File }) {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <img src={url} alt="" />
}

import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useToast } from '@/core/toast/useToast'
import { Field, Segmented } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { tagsQuery, useSaveTicket } from '@/modules/tickets/api'
import { useT } from '@/modules/tickets/i18n'
import { PERIODS, PRIORITIES, STATUSES, periodLabel, startISO } from '@/modules/tickets/lib/period'
import type { Period, Priority, Status, Ticket } from '@/modules/tickets/types'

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
  const start = startISO(period, date)

  return (
    <Modal
      title={tk ? t('form.editTitle') : t('form.newTitle')}
      confirmLabel={tk ? t('common.save') : t('common.add')}
      onClose={onClose}
      onConfirm={async () => {
        setTouched(true)
        if (!title.trim()) return false
        await save.mutateAsync({ id: tk?.id, period, period_start: start, title: title.trim(), notes: notes.trim(), status, priority, tag: tag.trim() })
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
    </Modal>
  )
}

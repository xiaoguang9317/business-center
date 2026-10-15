import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toISODate } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { categoriesQuery, useSaveEntry } from '@/modules/time/api'
import { useT } from '@/modules/time/i18n'
import { addDays, fmtDuration, parseDay, useNow } from '@/modules/time/lib/time'
import type { Entry } from '@/modules/time/types'

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
/** local "YYYY-MM-DD" + "HH:MM" → Date */
const at = (day: string, time: string) => {
  const [h, m] = time.split(':').map(Number)
  const d = parseDay(day)
  d.setHours(h || 0, m || 0, 0, 0)
  return d
}

/**
 * Add time by hand, or correct an entry (also the running one, whose end
 * stays open). An end earlier than the start means it ran past midnight.
 */
export function EntryForm({ entry: e, day, categoryId, onClose }: { entry?: Entry; day?: string; categoryId?: string; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const save = useSaveEntry()
  const cats = useQuery(categoriesQuery)
  const running = !!e && !e.ended_at

  // when the form opened (sets the defaults), and a clock for the checks
  const [now] = useState(() => new Date())
  const nowMs = useNow(15_000)
  const start0 = e ? new Date(e.started_at) : new Date(now.getTime() - 60 * 60_000)
  const end0 = e?.ended_at ? new Date(e.ended_at) : now
  const [cat, setCat] = useState(e?.category_id ?? categoryId ?? '')
  const [date, setDate] = useState(e ? toISODate(start0) : (day ?? toISODate(now)))
  const [from, setFrom] = useState(hhmm(e ? start0 : day && day !== toISODate(now) ? at(day, '09:00') : start0))
  const [to, setTo] = useState(hhmm(e ? end0 : day && day !== toISODate(now) ? at(day, '10:00') : end0))
  const [note, setNote] = useState(e?.note ?? '')
  const [touched, setTouched] = useState(false)

  // categories you can pick: the active ones, plus the entry's own (even if archived)
  const options = (cats.data ?? []).filter((c) => !c.archived || c.id === e?.category_id)
  const chosen = cat || options[0]?.id || ''

  const startAt = at(date, from)
  let endAt = at(date, to)
  const nextDay = !running && endAt <= startAt
  if (nextDay) endAt = addDays(endAt, 1)
  const secs = running ? (nowMs - startAt.getTime()) / 1000 : (endAt.getTime() - startAt.getTime()) / 1000
  const problem = !chosen
    ? t('entry.errCategory')
    : startAt.getTime() > nowMs + 60_000
      ? t('entry.errFuture')
      : !running && endAt.getTime() > nowMs + 60_000
        ? t('entry.errFuture')
        : secs > 24 * 3600
          ? t('entry.errLong')
          : null

  return (
    <Modal
      title={e ? t('entry.editTitle') : t('entry.newTitle')}
      description={running ? t('entry.runningDesc') : undefined}
      confirmLabel={e ? t('common.save') : t('common.add')}
      onClose={onClose}
      onConfirm={async () => {
        setTouched(true)
        if (problem) return false
        await save.mutateAsync({
          id: e?.id,
          category_id: chosen,
          started_at: startAt.toISOString(),
          ended_at: running ? null : endAt.toISOString(),
          note: note.trim(),
        })
        toast(e ? t('entry.saved') : t('entry.added', { d: fmtDuration(secs) }))
      }}
    >
      <Field label={t('entry.category')} htmlFor="tm-entry-cat">
        <select id="tm-entry-cat" className="select" value={chosen} onChange={(ev) => setCat(ev.target.value)}>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.archived ? ` (${t('cat.archivedShort')})` : ''}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('entry.date')} htmlFor="tm-entry-date">
        <input id="tm-entry-date" className="input" type="date" max={toISODate(now)} value={date} onChange={(ev) => ev.target.value && setDate(ev.target.value)} />
      </Field>
      <div className="row-2">
        <Field label={t('entry.from')} htmlFor="tm-entry-from">
          <input id="tm-entry-from" className="input" type="time" value={from} onChange={(ev) => ev.target.value && setFrom(ev.target.value)} />
        </Field>
        <Field label={t('entry.to')} htmlFor="tm-entry-to" hint={nextDay ? t('entry.nextDay') : undefined}>
          {running ? (
            <input id="tm-entry-to" className="input" disabled value={t('entry.runningNow')} />
          ) : (
            <input id="tm-entry-to" className="input" type="time" value={to} onChange={(ev) => ev.target.value && setTo(ev.target.value)} />
          )}
        </Field>
      </div>
      <Field label={<>{t('entry.note')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor="tm-entry-note">
        <input id="tm-entry-note" className="input" maxLength={500} placeholder={t('entry.notePh')} value={note} onChange={(ev) => setNote(ev.target.value)} />
      </Field>
      <div className="tm-entry-sum">
        <span>{t('entry.duration')}</span>
        <b>{secs > 0 ? fmtDuration(secs) : '—'}</b>
      </div>
      {touched && problem && <p className="m-0 text-[13px] text-bad">{problem}</p>}
    </Modal>
  )
}

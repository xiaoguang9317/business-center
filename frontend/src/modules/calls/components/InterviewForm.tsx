import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarCheck, CalendarClock, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Field, Segmented } from '@/ui/inputs'
import { Drawer, Modal } from '@/ui/Overlay'
import { conflictsQuery, connectionsQuery, useDeleteInterview, useSaveInterview } from '@/modules/calls/api'
import { civilOf, fmtIn, keyC, parseC, timeIn, tzAbbr, tzCity, zoned, zparts } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import type { Interview, InterviewStatus } from '@/modules/calls/types'
import { STATUS_LABELS } from '@/modules/calls/lib/status'

const DURATIONS = [15, 30, 45, 60, 90, 120]
const OTHER = '__other__'

const pad = (n: number) => String(n).padStart(2, '0')

/** Form fields; date and time are wall-clock values in the primary zone `tz`. */
function initialState(tz: string, iv?: Interview, at?: Date) {
  const start = iv ? new Date(iv.starts_at) : at ?? nextHalfHour()
  const p = zparts(start, tz)
  const minutes = iv ? Math.round((new Date(iv.ends_at).getTime() - start.getTime()) / 60000) : 45
  return {
    candidate_name: iv?.candidate_name ?? '',
    candidate_email: iv?.candidate_email ?? '',
    title: iv?.title ?? '',
    who: iv ? (iv.connection_id ?? (iv.interviewer_name ? OTHER : '')) : '',
    interviewer_name: iv && !iv.connection_id ? iv.interviewer_name : '',
    date: keyC(civilOf(start, tz)),
    time: `${pad(p.h)}:${pad(p.mi)}`,
    duration: minutes,
    location: iv?.location ?? '',
    notes: iv?.notes ?? '',
    status: (iv?.status ?? 'scheduled') as InterviewStatus,
  }
}

function nextHalfHour() {
  const d = new Date()
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0)
  return d
}

/** Create or edit an interview; warns live about calendar conflicts. */
export function InterviewForm({ interview, at, onClose }: { interview?: Interview; at?: Date; onClose: () => void }) {
  const toast = useToast()
  const save = useSaveInterview()
  const people = useQuery(connectionsQuery)
  const zones = useTzSettings()
  const tz = zones.primary
  const [f, setF] = useState(() => initialState(tz, interview, at))
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [now] = useState(() => new Date())
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }))

  const day = parseC(f.date)
  const [hh, mm] = (f.time || '00:00').split(':').map(Number)
  const start = day && Number.isFinite(hh) && Number.isFinite(mm) ? zoned(day, hh, mm, tz) : new Date(NaN)
  const validTime = !Number.isNaN(start.getTime())
  const end = new Date(start.getTime() + f.duration * 60000)
  const linked = f.who && f.who !== OTHER ? f.who : ''

  const conflicts = useQuery({
    ...conflictsQuery(linked, validTime ? start.toISOString() : '', validTime ? end.toISOString() : '', interview?.id),
    enabled: !!linked && validTime && f.status === 'scheduled',
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!f.candidate_name.trim()) return setError('Enter the candidate’s name.')
    if (!validTime) return setError('Pick a valid date and time.')
    if (f.who === OTHER && !f.interviewer_name.trim()) return setError('Enter the interviewer’s name, or pick a connected calendar.')
    save.mutate(
      {
        id: interview?.id,
        candidate_name: f.candidate_name,
        candidate_email: f.candidate_email,
        title: f.title,
        connection_id: linked,
        interviewer_name: f.who === OTHER ? f.interviewer_name : '',
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        location: f.location,
        notes: f.notes,
        status: f.status,
      },
      {
        onSuccess: (iv) => {
          toast(interview ? 'Interview updated' : `Interview with ${iv.candidate_name} scheduled`)
          onClose()
        },
        onError: (err) => setError(err.message),
      },
    )
  }

  const durations = DURATIONS.includes(f.duration) ? DURATIONS : [...DURATIONS, f.duration].sort((a, b) => a - b)
  const conflictList = conflicts.data?.conflicts ?? []

  return (
    <Drawer onClose={onClose} label={interview ? 'Edit interview' : 'New interview'}>
      <form className="contents" onSubmit={submit} noValidate>
        <div className="drawer-head">
          <div>
            <div className="text-xs text-muted">Call Manager</div>
            <h3 className="mt-0.5 text-[17px]">{interview ? 'Edit interview' : 'Schedule an interview'}</h3>
          </div>
          <Button variant="ghost" icon aria-label="Close" onClick={onClose}><X size={18} /></Button>
        </div>

        <div className="drawer-body">
          <div className="row-2">
            <Field label="Candidate" htmlFor="iv-name">
              <input id="iv-name" className="input" autoFocus={!interview} maxLength={120} placeholder="Jane Doe" value={f.candidate_name} onChange={(e) => set('candidate_name', e.target.value)} />
            </Field>
            <Field label={<>Email <span className="muted">(optional)</span></>} htmlFor="iv-email">
              <input id="iv-email" className="input" type="email" maxLength={200} placeholder="jane@example.com" value={f.candidate_email} onChange={(e) => set('candidate_email', e.target.value)} />
            </Field>
          </div>

          <Field label="Interviewer" htmlFor="iv-who" hint={people.data?.length ? 'Pick a connected calendar to check for conflicts.' : 'Connect calendars under Call Manager → Calendars to check availability.'}>
            <select id="iv-who" className="select" value={f.who} onChange={(e) => set('who', e.target.value)}>
              <option value="">Not assigned</option>
              {people.data?.map((c) => <option key={c.id} value={c.id}>{c.person_name} — {c.email}</option>)}
              <option value={OTHER}>Someone else (type a name)…</option>
            </select>
          </Field>
          {f.who === OTHER && (
            <Field label="Interviewer name" htmlFor="iv-iname">
              <input id="iv-iname" className="input" maxLength={120} value={f.interviewer_name} onChange={(e) => set('interviewer_name', e.target.value)} />
            </Field>
          )}

          <div className="duration-row">
            <Field label="Date" htmlFor="iv-date">
              <input id="iv-date" className="input" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
            </Field>
            <Field label={<>Start <span className="muted">({tzAbbr(tz, validTime ? start : now)})</span></>} htmlFor="iv-time">
              <input id="iv-time" className="input" type="time" step={300} value={f.time} onChange={(e) => set('time', e.target.value)} />
            </Field>
            <Field label="Duration" htmlFor="iv-dur">
              <select id="iv-dur" className="select" value={f.duration} onChange={(e) => set('duration', Number(e.target.value))}>
                {durations.map((d) => <option key={d} value={d}>{d < 60 ? `${d} min` : `${d / 60} h${d % 60 ? ` ${d % 60} min` : ''}`}</option>)}
              </select>
            </Field>
          </div>

          {validTime && zones.extra.length > 0 && (
            <div className="tz-convert">
              {zones.extra.map((z) => {
                const otherDay = fmtIn(start, z.tz, { weekday: 'short' }) !== fmtIn(start, tz, { weekday: 'short' })
                return (
                  <span key={z.tz}>
                    <b>{z.label || tzCity(z.tz)}</b> {timeIn(start, z.tz)} – {timeIn(end, z.tz)}
                    {otherDay && <em> ({fmtIn(start, z.tz, { weekday: 'short' })})</em>}
                  </span>
                )
              })}
            </div>
          )}

          {linked && validTime && f.status === 'scheduled' && (
            <ConflictBox
              loading={conflicts.isFetching && !conflicts.data}
              person={people.data?.find((p) => p.id === linked)?.person_name ?? 'the interviewer'}
              conflicts={conflictList}
              error={conflicts.data?.errors?.[0]?.message}
              tz={tz}
            />
          )}

          <Field label={<>Location or meeting link <span className="muted">(optional)</span></>} htmlFor="iv-loc">
            <input id="iv-loc" className="input" maxLength={500} placeholder="https://meet.google.com/… or Room 3" value={f.location} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <Field label={<>Title <span className="muted">(optional)</span></>} htmlFor="iv-title" hint={`Defaults to “Interview: ${f.candidate_name || 'candidate'}”`}>
            <input id="iv-title" className="input" maxLength={200} value={f.title} onChange={(e) => set('title', e.target.value)} />
          </Field>
          {interview && (
            <Field label="Status">
              <Segmented
                label="Status"
                value={f.status}
                onChange={(v) => set('status', v)}
                options={(Object.keys(STATUS_LABELS) as InterviewStatus[]).map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
              />
            </Field>
          )}
          <Field label={<>Notes <span className="muted">(optional)</span></>} htmlFor="iv-notes">
            <textarea id="iv-notes" className="textarea" rows={4} maxLength={5000} placeholder="Role, agenda, feedback…" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
          {error && <div className="error-box"><AlertTriangle size={15} /><span>{error}</span></div>}
        </div>

        <div className="drawer-foot">
          {interview ? (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}><Trash2 size={15} /> Delete</Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={save.isPending}>
              <CalendarCheck size={15} /> {interview ? 'Save changes' : 'Schedule'}
            </Button>
          </div>
        </div>
      </form>
      {confirmDelete && interview && <DeleteInterview interview={interview} onClose={() => setConfirmDelete(false)} onDeleted={onClose} />}
    </Drawer>
  )
}

function ConflictBox({ loading, person, conflicts, error, tz }: {
  tz: string
  loading: boolean
  person: string
  conflicts: { id: string; title: string; start: string; end: string; kind: string; person: string; color: number | null }[]
  error?: string
}) {
  if (loading) return <div className="conflict-box neutral"><div className="head"><CalendarClock size={16} /> Checking {person}’s calendar…</div></div>
  if (error) return <div className="conflict-box warn"><div className="head"><AlertTriangle size={16} /> Couldn’t check {person}’s calendar</div><span>{error}</span></div>
  if (!conflicts.length) return <div className="conflict-box ok"><div className="head"><CalendarCheck size={16} /> {person} is free at this time</div></div>
  return (
    <div className="conflict-box warn">
      <div className="head"><AlertTriangle size={16} /> {conflicts.length === 1 ? 'Overlaps 1 event' : `Overlaps ${conflicts.length} events`} for {person}</div>
      <ul>
        {conflicts.map((c) => (
          <li key={c.id}>
            {timeIn(new Date(c.start), tz)} – {timeIn(new Date(c.end), tz)} — {c.kind === 'interview' ? 'Interview: ' : ''}{c.title}
          </li>
        ))}
      </ul>
      <span className="text-text-2">You can still schedule it.</span>
    </div>
  )
}

function DeleteInterview({ interview, onClose, onDeleted }: { interview: Interview; onClose: () => void; onDeleted: () => void }) {
  const del = useDeleteInterview()
  const toast = useToast()
  return (
    <Modal
      title="Delete this interview?"
      description={<>The interview with <b>{interview.candidate_name}</b> will be removed. To keep a record, set its status to Cancelled instead.</>}
      confirmLabel="Delete interview"
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(interview.id)
        toast('Interview deleted')
        onDeleted()
      }}
    />
  )
}


import { Globe, LocateFixed, Plus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { allTimeZones, deviceTz, offsetLabel, offsetMin, timeIn, tzCity, validTz } from '@/modules/calls/lib/tz'
import { MAX_EXTRA_ZONES, setTzSettings, useTzSettings } from '@/modules/calls/lib/tzSettings'

/** Shared <datalist> of every IANA zone, labelled with its current offset. */
function ZoneOptions({ id }: { id: string }) {
  const [now] = useState(() => new Date())
  return (
    <datalist id={id}>
      {allTimeZones().map((z) => <option key={z} value={z}>{`${tzCity(z)} · ${offsetLabel(offsetMin(now, z))}`}</option>)}
    </datalist>
  )
}

/** Pick the schedule's primary zone and up to four extra zones. */
export function TimeZoneDialog({ onClose }: { onClose: () => void }) {
  const current = useTzSettings()
  const listId = useId()
  const [primary, setPrimary] = useState(current.primary)
  const [extra, setExtra] = useState(current.extra)
  const [adding, setAdding] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  const add = () => {
    const tz = adding.trim()
    if (!validTz(tz)) return setError(`“${tz}” isn’t a time zone. Pick one from the list, e.g. America/New_York.`)
    if (tz === primary || extra.some((z) => z.tz === tz)) return setError('That zone is already shown.')
    setExtra([...extra, { tz, label: '' }])
    setAdding('')
    setError(null)
  }

  return (
    <Modal
      title="Time zones"
      description="The calendar is laid out in the primary zone. Extra zones get their own hour column and clock. Saved in this browser."
      confirmLabel="Save"
      onClose={onClose}
      onConfirm={() => {
        if (!validTz(primary.trim())) throw new Error('Pick a valid primary time zone.')
        setTzSettings({ primary: primary.trim(), extra: extra.filter((z) => z.tz !== primary.trim()) })
      }}
    >
      <ZoneOptions id={listId} />
      <Field label="Primary time zone" htmlFor="tz-primary" hint={validTz(primary) ? `Now ${timeIn(now, primary)} · ${offsetLabel(offsetMin(now, primary))}` : 'Type to search, e.g. Tbilisi or New_York'}>
        <div className="flex gap-2">
          <input id="tz-primary" className="input" list={listId} value={primary} onChange={(e) => setPrimary(e.target.value)} spellCheck={false} />
          <Button title="Use this device’s time zone" aria-label="Use device time zone" icon onClick={() => setPrimary(deviceTz())}><LocateFixed size={16} /></Button>
        </div>
      </Field>

      <Field label={`Extra time zones (${extra.length}/${MAX_EXTRA_ZONES})`}>
        <div className="flex flex-col gap-2">
          {extra.map((z, i) => (
            <div key={z.tz} className="tz-row">
              <Globe size={15} className="text-muted" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium">{tzCity(z.tz)} <span className="text-muted">· {timeIn(now, z.tz)} · {offsetLabel(offsetMin(now, z.tz))}</span></div>
                <input
                  className="input mt-1 h-8! text-[13px]"
                  placeholder="Label (optional), e.g. NY office"
                  maxLength={24}
                  value={z.label}
                  onChange={(e) => setExtra(extra.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                />
              </div>
              <Button size="sm" variant="ghost" icon aria-label={`Remove ${z.tz}`} onClick={() => setExtra(extra.filter((_, j) => j !== i))}><X size={15} /></Button>
            </div>
          ))}
          {extra.length < MAX_EXTRA_ZONES && (
            <div className="flex gap-2">
              <input
                className="input"
                list={listId}
                placeholder="Add a time zone, e.g. Europe/London"
                value={adding}
                spellCheck={false}
                onChange={(e) => setAdding(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    add()
                  }
                }}
              />
              <Button onClick={add} disabled={!adding.trim()}><Plus size={15} /> Add</Button>
            </div>
          )}
          {error && <span className="text-[12.5px] text-bad">{error}</span>}
        </div>
      </Field>
    </Modal>
  )
}

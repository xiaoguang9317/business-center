import { Globe, LocateFixed, Plus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { allTimeZones, deviceTz, offsetLabel, offsetMin, timeIn, tzCity, validTz } from '@/modules/calls/lib/tz'
import { MAX_EXTRA_ZONES, setTzSettings, useTzSettings } from '@/modules/calls/lib/tzSettings'
import { useT } from '@/modules/calls/i18n'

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
  const t = useT()
  const current = useTzSettings()
  const listId = useId()
  const [primary, setPrimary] = useState(current.primary)
  const [extra, setExtra] = useState(current.extra)
  const [adding, setAdding] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  const add = () => {
    const tz = adding.trim()
    if (!validTz(tz)) return setError(t('tz.invalid', { tz }))
    if (tz === primary || extra.some((z) => z.tz === tz)) return setError(t('tz.dup'))
    setExtra([...extra, { tz, label: '' }])
    setAdding('')
    setError(null)
  }

  return (
    <Modal
      title={t('tz.title')}
      description={t('tz.desc')}
      confirmLabel={t('common.save')}
      onClose={onClose}
      onConfirm={() => {
        if (!validTz(primary.trim())) throw new Error(t('tz.pickPrimary'))
        setTzSettings({ primary: primary.trim(), extra: extra.filter((z) => z.tz !== primary.trim()) })
      }}
    >
      <ZoneOptions id={listId} />
      <Field label={t('tz.primary')} htmlFor="tz-primary" hint={validTz(primary) ? t('tz.now', { time: timeIn(now, primary), offset: offsetLabel(offsetMin(now, primary)) }) : t('tz.searchHint')}>
        <div className="flex gap-2">
          <input id="tz-primary" className="input" list={listId} value={primary} onChange={(e) => setPrimary(e.target.value)} spellCheck={false} />
          <Button title={t('tz.useDevice')} aria-label={t('tz.useDeviceAria')} icon onClick={() => setPrimary(deviceTz())}><LocateFixed size={16} /></Button>
        </div>
      </Field>

      <Field label={t('tz.extra', { n: extra.length, max: MAX_EXTRA_ZONES })}>
        <div className="flex flex-col gap-2">
          {extra.map((z, i) => (
            <div key={z.tz} className="tz-row">
              <Globe size={15} className="text-muted" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium">{tzCity(z.tz)} <span className="text-muted">· {timeIn(now, z.tz)} · {offsetLabel(offsetMin(now, z.tz))}</span></div>
                <input
                  className="input mt-1 h-8! text-[13px]"
                  placeholder={t('tz.labelPh')}
                  maxLength={24}
                  value={z.label}
                  onChange={(e) => setExtra(extra.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                />
              </div>
              <Button size="sm" variant="ghost" icon aria-label={t('tz.remove', { tz: z.tz })} onClick={() => setExtra(extra.filter((_, j) => j !== i))}><X size={15} /></Button>
            </div>
          ))}
          {extra.length < MAX_EXTRA_ZONES && (
            <div className="flex gap-2">
              <input
                className="input"
                list={listId}
                placeholder={t('tz.addPh')}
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
              <Button onClick={add} disabled={!adding.trim()}><Plus size={15} /> {t('common.add')}</Button>
            </div>
          )}
          {error && <span className="text-[12.5px] text-bad">{error}</span>}
        </div>
      </Field>
    </Modal>
  )
}

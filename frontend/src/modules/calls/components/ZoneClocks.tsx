import { useEffect, useState } from 'react'
import { cn } from '@/core/lib/cn'
import { fmtIn, offsetMin, timeIn, tzAbbr, tzCity } from '@/modules/calls/lib/tz'
import type { TzSettings } from '@/modules/calls/lib/tzSettings'
import { t as tr, useT } from '@/modules/calls/i18n'

function diffLabel(min: number) {
  if (min === 0) return tr('zone.same')
  const h = Math.trunc(min / 60)
  const m = Math.abs(min % 60)
  return tr('zone.diff', { d: `${min > 0 ? '+' : '−'}${Math.abs(h)}${m ? `:${String(m).padStart(2, '0')}` : ''}` })
}

/** Live clocks for the primary and extra zones. */
export function ZoneClocks({ zones }: { zones: TzSettings }) {
  const t = useT()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])
  const base = offsetMin(now, zones.primary)
  const all = [{ tz: zones.primary, label: '', primary: true }, ...zones.extra.map((z) => ({ ...z, primary: false }))]

  return (
    <div className="zone-clocks" aria-label={t('tz.title')}>
      {all.map((z) => {
        const day = fmtIn(now, z.tz, { weekday: 'short' })
        const sameDay = day === fmtIn(now, zones.primary, { weekday: 'short' })
        return (
          <div key={z.tz} className={cn('zclock', z.primary && 'primary')} title={z.tz}>
            <span className="zname">{z.label || tzCity(z.tz)}</span>
            <b>{timeIn(now, z.tz)}</b>
            <span className="zmeta">
              {!sameDay && `${day} · `}{tzAbbr(z.tz, now)}{!z.primary && ` · ${diffLabel(offsetMin(now, z.tz) - base)}`}
            </span>
          </div>
        )
      })}
    </div>
  )
}

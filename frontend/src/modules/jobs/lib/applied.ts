// Applied time of an application: the wall-clock time in the zone it was applied in.

import { deviceTz, validTz, zoned, zparts } from '@/modules/calls/lib/tz'
import type { Application } from '@/modules/jobs/types'

/** Common zones across the US, Europe, Asia and Latin America. */
export const COMMON_ZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Mexico_City',
  'America/Bogota',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Warsaw',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Seoul',
  'Asia/Tokyo',
  'UTC',
]

const FIXED = /^UTC([+-])(\d{2}):(\d{2})$/

/** "UTC-05:00" style fixed offset. */
export const isFixedOffset = (tz: string) => FIXED.test(tz)

/** Zones for the select: the common list plus the browser's and the current one when missing. */
export function zoneOptions(current?: string) {
  const out = [...COMMON_ZONES]
  for (const z of [deviceTz(), current]) if (z && !out.includes(z)) out.unshift(z)
  return out
}

/** Typographic minus for display: "UTC-05:00" → "UTC−05:00". */
const niceMinus = (s: string) => s.replace('-', '−')

/** "UTC−05:00 · America/Chicago", or just the offset when the zone is one. */
export function appliedZoneLabel(a: Pick<Application, 'applied_tz' | 'applied_offset'>) {
  const tz = a.applied_tz ?? ''
  if (isFixedOffset(tz)) return niceMinus(tz)
  const off = a.applied_offset ? `UTC${niceMinus(a.applied_offset)}` : ''
  return [off, tz].filter(Boolean).join(' · ')
}

/** Default zone for a new entry. */
export const defaultZone = () => {
  const z = deviceTz()
  return validTz(z) ? z : 'UTC'
}

/** "YYYY-MM-DDTHH:mm:ss" wall time in `tz` → the instant, or null when invalid. */
export function wallToInstant(wall: string, tz: string): Date | null {
  const m = wall.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/)
  if (!m) return null
  const [y, mo, d, h, mi, s] = [+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0)]
  const f = tz.match(FIXED)
  if (f) {
    const off = (f[1] === '-' ? -1 : 1) * (+f[2] * 60 + +f[3])
    return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - off * 60000)
  }
  if (!validTz(tz)) return null
  return new Date(zoned({ y, m: mo, d }, h, mi, tz).getTime() + s * 1000)
}

/** Server "YYYY-MM-DD HH:mm:ss" → value for <input type="datetime-local" step="1">. */
export const toWallInput = (appliedAt: string) => appliedAt.trim().replace(' ', 'T').slice(0, 19)

const pad = (n: number) => String(n).padStart(2, '0')

/** The wall time of an instant in a zone (IANA or "UTC±HH:MM") as an input value; now by default. */
export function wallAt(tz: string, date = new Date()) {
  const f = tz.match(FIXED)
  if (f) {
    const off = (f[1] === '-' ? -1 : 1) * (+f[2] * 60 + +f[3])
    return new Date(date.getTime() + off * 60000).toISOString().slice(0, 19)
  }
  const p = zparts(date, validTz(tz) ? tz : 'UTC')
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`
}

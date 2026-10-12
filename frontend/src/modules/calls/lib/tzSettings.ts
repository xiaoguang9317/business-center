import { useSyncExternalStore } from 'react'
import { storage } from '@/core/lib/storage'
import { deviceTz, validTz } from './tz'

/** The schedule's zones: one primary (layout) zone plus labelled extras. */
export type TzSettings = {
  primary: string
  extra: { tz: string; label: string }[]
}

export const MAX_EXTRA_ZONES = 4
const KEY = 'bc.calls.timezones'

let cache: TzSettings | null = null
const listeners = new Set<() => void>()

function load(): TzSettings {
  try {
    const raw = JSON.parse(storage.get(KEY) ?? 'null') as TzSettings | null
    if (raw && validTz(raw.primary)) {
      return {
        primary: raw.primary,
        extra: (raw.extra ?? []).filter((z) => validTz(z.tz)).slice(0, MAX_EXTRA_ZONES).map((z) => ({ tz: z.tz, label: String(z.label ?? '') })),
      }
    }
  } catch {
    /* bad JSON: fall back to defaults */
  }
  return { primary: deviceTz(), extra: [] }
}

function get() {
  if (!cache) cache = load()
  return cache
}

/** Saves zone settings for this browser and notifies every subscriber. */
export function setTzSettings(next: TzSettings) {
  cache = next
  storage.set(KEY, JSON.stringify(next))
  listeners.forEach((l) => l())
}

/** Current zone settings; re-renders when they change. */
export function useTzSettings(): TzSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    get,
    get,
  )
}

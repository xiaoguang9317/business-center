import { useSyncExternalStore } from 'react'
import { storage } from '@/core/lib/storage'

// Screen lock state, kept in localStorage so it survives reloads and is
// shared by every open tab (the `storage` event syncs them).
const LOCK_KEY = 'bc.locked'
const ACTIVITY_KEY = 'bc.lastActivity'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === LOCK_KEY || e.key === null) notify()
  })
}

export const isLocked = () => storage.get(LOCK_KEY) === '1'

export function lockScreen() {
  storage.set(LOCK_KEY, '1')
  notify()
}

export function unlockScreen() {
  storage.set(LOCK_KEY, null)
  markActivity(true)
  notify()
}

/** Clears the lock (on sign-out, so the next sign-in starts unlocked). */
export function clearLock() {
  storage.set(LOCK_KEY, null)
  storage.set(ACTIVITY_KEY, null)
  notify()
}

let lastWrite = 0
/** Records user activity; writes are throttled to once per 5 s. */
export function markActivity(force = false) {
  const now = Date.now()
  if (!force && now - lastWrite < 5000) return
  lastWrite = now
  storage.set(ACTIVITY_KEY, String(now))
}

/** Last activity in any tab (ms since epoch); 0 if unknown. */
export const lastActivity = () => Number(storage.get(ACTIVITY_KEY)) || 0

export function useLocked() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    isLocked,
    isLocked,
  )
}

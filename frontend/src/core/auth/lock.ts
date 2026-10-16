import { useSyncExternalStore } from 'react'
import { storage } from '@/core/lib/storage'

// Screen lock state, kept in localStorage so it survives reloads and is
// shared by every open tab (the `storage` event syncs them).
// Locking is manual only (user menu / command palette).
const LOCK_KEY = 'bc.locked'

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
  notify()
}

/** Clears the lock (on sign-out, so the next sign-in starts unlocked). */
export function clearLock() {
  storage.set(LOCK_KEY, null)
  notify()
}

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

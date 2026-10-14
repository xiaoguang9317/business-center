import { useSyncExternalStore } from 'react'
import { storage } from '@/core/lib/storage'

export type Locale = 'en' | 'zh'

export const LOCALES: { value: Locale; label: string; short: string }[] = [
  { value: 'en', label: 'English', short: 'EN' },
  { value: 'zh', label: '中文', short: '中' },
]

const KEY = 'bc.lang'
const listeners = new Set<() => void>()

function initial(): Locale {
  const saved = storage.get(KEY)
  if (saved === 'en' || saved === 'zh') return saved
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

let current: Locale = initial()
apply(current)

function apply(l: Locale) {
  if (typeof document !== 'undefined') document.documentElement.lang = l === 'zh' ? 'zh-CN' : 'en'
}

/** The active UI language (non-reactive; use useLocale in components). */
export const getLocale = () => current

export function setLocale(l: Locale) {
  if (l === current) return
  current = l
  storage.set(KEY, l)
  apply(l)
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  // keep tabs in sync
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY && (e.newValue === 'en' || e.newValue === 'zh') && e.newValue !== current) {
      current = e.newValue
      apply(current)
      listeners.forEach((f) => f())
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', onStorage)
  }
}

/** The active UI language; re-renders when it changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale)
}

/** BCP 47 tag for Intl formatters (dates, numbers) in the active language. */
export function intlLocale(l: Locale = current) {
  return l === 'zh' ? 'zh-CN' : 'en-US'
}

import { createContext, useCallback, useContext } from 'react'
import { t } from '@/core/i18n/strings'

export type ToastKind = 'ok' | 'err'
export type ToastFn = (msg: string, kind?: ToastKind) => void

export const ToastContext = createContext<ToastFn | null>(null)

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}

/** Copies text and confirms with a toast. */
export function useCopy() {
  const toast = useToast()
  return useCallback(
    async (text: string, what?: string) => {
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        const ta = Object.assign(document.createElement('textarea'), { value: text })
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
      }
      toast(t('copy.done', { what: what ?? t('copy.value') }))
    },
    [toast],
  )
}

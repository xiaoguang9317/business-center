import { Check, X } from 'lucide-react'
import { useCallback, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/core/lib/cn'
import { ToastContext, type ToastFn, type ToastKind as Kind } from '@/core/toast/useToast'

type Toast = { id: number; msg: string; kind: Kind; leaving?: boolean }
let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const push = useCallback<ToastFn>((msg, kind = 'ok') => {
    const id = nextId++
    setToasts((t) => [...t, { id, msg, kind }])
    setTimeout(() => setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x))), 2600)
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2850)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      {createPortal(
        <div id="toasts" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={cn('toast', t.kind, t.leaving && 'out')}>
              <span className="ti">{t.kind === 'ok' ? <Check /> : <X />}</span>
              <span>{t.msg}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

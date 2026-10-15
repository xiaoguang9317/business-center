import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '@/core/i18n/strings'
import { Button } from '@/ui/Button'
import { overlayStack as stack } from '@/ui/overlayStack'

function useOverlay(onClose: () => void) {
  const id = useId()
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    stack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id) {
        e.preventDefault()
        close.current()
      }
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      stack.splice(stack.indexOf(id), 1)
      document.removeEventListener('keydown', onKey)
      if (!stack.length) document.body.style.overflow = prevOverflow
    }
  }, [id])
}

/** Right-hand slide-in panel. */
export function Drawer({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useOverlay(onClose)
  return createPortal(
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </aside>
    </>,
    document.body,
  )
}

const noop = () => {}

type ModalProps = {
  title: string
  description?: ReactNode
  children?: ReactNode
  confirmLabel?: string
  /** text of the Cancel button; null hides it (e.g. a final "Done" step) */
  cancelLabel?: string | null
  danger?: boolean
  /** false: Esc and clicks outside don't close it (e.g. codes shown only once) */
  dismissible?: boolean
  onClose: () => void
  /** May throw: the error message is shown and the dialog stays open. Return false to stay open. */
  onConfirm: () => Promise<unknown> | unknown
}

/** Centered dialog with Cancel / Confirm. The body is a <form>, so Enter submits. */
export function Modal({ title, description, children, confirmLabel, cancelLabel, danger, dismissible = true, onClose, onConfirm }: ModalProps) {
  useOverlay(dismissible ? onClose : noop)
  const t = useT()
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const first = formRef.current?.querySelector<HTMLElement>('input, textarea, select') ?? formRef.current?.querySelector<HTMLElement>('button[type=submit]')
    setTimeout(() => first?.focus(), 30)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const keep = (await onConfirm()) === false
      if (keep) setBusy(false)
      else onClose()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return createPortal(
    <>
      <div className="overlay" onClick={dismissible ? onClose : undefined} />
      <div className="modal-wrap">
        <form ref={formRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={submit} noValidate>
          <div className="modal-head">
            <h3 id={titleId}>{title}</h3>
            {description && <p>{description}</p>}
          </div>
          {children ? <div className="modal-body">{children}</div> : <div className="h-2" />}
          {error && <div className="px-[22px] text-[13px] text-bad">{error}</div>}
          <div className="modal-foot">
            {cancelLabel !== null && <Button onClick={onClose}>{cancelLabel ?? t('common.cancel')}</Button>}
            <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>
              {confirmLabel ?? t('common.confirm')}
            </Button>
          </div>
        </form>
      </div>
    </>,
    document.body,
  )
}

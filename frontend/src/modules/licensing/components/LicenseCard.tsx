import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/core/lib/cn'
import { CODE_PLACEHOLDER } from '@/modules/licensing/lib/code'
import { useT } from '@/modules/licensing/i18n'

type Props = {
  productName: string
  productCode: string
  licenseKey: ReactNode | null // null shows the dimmed placeholder
  payload: ReactNode
  customer: ReactNode
  validThru: ReactNode
  signer: ReactNode
  /** gentle idle float (login screen) */
  float?: boolean
  /** bumps the "pop" animation when this value changes */
  revealId?: string | number
  className?: string
}

/** The credit-card style license visual, with pointer tilt + glare. */
export function LicenseCard({ productName, productCode, licenseKey, payload, customer, validThru, signer, float, revealId, className }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const t = useT()

  useEffect(() => {
    const el = ref.current
    if (!el || revealId === undefined) return
    el.classList.remove('revealed')
    void el.offsetWidth
    el.classList.add('revealed')
  }, [revealId])

  return (
    <div
      ref={ref}
      className={cn('lcard', float && 'float', className)}
      onMouseMove={(e) => {
        if (float) return
        const el = e.currentTarget
        const r = el.getBoundingClientRect()
        const px = (e.clientX - r.left) / r.width
        const py = (e.clientY - r.top) / r.height
        el.style.setProperty('--mx', `${px * 100}%`)
        el.style.setProperty('--my', `${py * 100}%`)
        el.style.transform = `perspective(900px) rotateY(${(px - 0.5) * 8}deg) rotateX(${(0.5 - py) * 8}deg)`
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = ''
      }}
    >
      <div className="top">
        <div className="prod">
          {productName}
          <small>{productCode}</small>
        </div>
        <div className="chipset" />
      </div>
      <div>
        <div className="lbl">{t('field.licenseKey')}</div>
        <div className="key selectable">{licenseKey ?? <span className="dim">{CODE_PLACEHOLDER}</span>}</div>
        <div className="payload">{t('card.payload')} · {payload}</div>
      </div>
      <div className="bottom">
        <div className="meta">
          <div>
            <span className="lbl">{t('card.licensedTo')}</span>
            <b>{customer}</b>
          </div>
          <div>
            <span className="lbl">{t('card.validThru')}</span>
            <b>{validThru}</b>
          </div>
        </div>
        <div className="sig">{signer}</div>
      </div>
    </div>
  )
}

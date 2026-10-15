import { X } from 'lucide-react'
import { useRef, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { cleanCode, CODE_PLACEHOLDER, formatCode } from '@/modules/licensing/lib/code'

export function Field({ label, htmlFor, hint, error, children, className }: {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  error?: string | null
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('field', className)}>
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="label">{label}</span>}
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="err">{error}</span>}
    </div>
  )
}

type CodeInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onValueChange: (v: string) => void
  invalid?: boolean
  xl?: boolean
  ref?: Ref<HTMLInputElement>
}

/** Text input that live-formats to XXXX-XXXX-XXXX-XXXX and keeps the caret in place. */
export function CodeInput({ value, onValueChange, invalid, xl, className, ref: outerRef, ...rest }: CodeInputProps) {
  const ref = useRef<HTMLInputElement | null>(null)
  return (
    <input
      ref={(el) => {
        ref.current = el
        if (typeof outerRef === 'function') outerRef(el)
        else if (outerRef) outerRef.current = el
      }}
      className={cn('input code', xl && 'xl', invalid && 'invalid', className)}
      placeholder={CODE_PLACEHOLDER}
      autoComplete="off"
      spellCheck={false}
      value={value}
      onChange={(e) => {
        const el = e.target
        const sigBefore = cleanCode(el.value.slice(0, el.selectionStart ?? el.value.length)).length
        const next = formatCode(el.value)
        onValueChange(next)
        // restore the caret after React re-renders the formatted value
        requestAnimationFrame(() => {
          const input = ref.current
          if (!input) return
          let pos = 0
          let seen = 0
          while (pos < next.length && seen < sigBefore) {
            if (next[pos] !== '-') seen++
            pos++
          }
          if (next[pos] === '-' && sigBefore > 0 && sigBefore % 4 === 0) pos++
          input.setSelectionRange(pos, pos)
        })
      }}
      {...rest}
    />
  )
}

type OtpInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onValueChange: (v: string) => void
  /** submit the surrounding form as soon as all six digits are in (default true) */
  autoSubmit?: boolean
  ref?: Ref<HTMLInputElement>
}

/** 6-digit authenticator code: digits only (pasted spaces are dropped); submits its form once complete. */
export function OtpInput({ value, onValueChange, autoSubmit = true, className, ...rest }: OtpInputProps) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      placeholder="000000"
      spellCheck={false}
      {...rest}
      className={cn('input otp', className)}
      value={value}
      onChange={(e) => {
        const next = e.target.value.replace(/\D/g, '').slice(0, 6)
        onValueChange(next)
        if (autoSubmit && next.length === 6 && next !== value) {
          const form = e.target.form
          // after React has re-rendered with the new value, so the submit handler sees it
          setTimeout(() => form?.requestSubmit())
        }
      }}
    />
  )
}

/** Recovery code (e.g. k7m2-9xq4-hp3d) or any other free-form one-time code. */
export function RecoveryCodeInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      type="text"
      placeholder="xxxx-xxxx-xxxx"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={40}
      {...rest}
      className={cn('input mono', className)}
    />
  )
}

/** Chip input: Enter or comma adds, Backspace on empty removes the last. */
export function TagInput({ id, value, onChange, placeholder }: {
  id?: string
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
}) {
  const t = useT()
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const commit = () => {
    const add = draft
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .filter((v) => v && v.length <= 64 && !value.includes(v))
    if (add.length) onChange([...value, ...new Set(add)])
    setDraft('')
  }

  return (
    <div className="tags" onClick={() => inputRef.current?.focus()}>
      {value.map((tag) => (
        <span key={tag} className="tag">
          {tag}
          <button type="button" aria-label={t('tag.remove', { tag })} onClick={() => onChange(value.filter((v) => v !== tag))}>
            <X size={13} />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        id={id}
        value={draft}
        placeholder={value.length ? '' : placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            commit()
          }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
      />
    </div>
  )
}

/** Segmented control (single choice). */
export function Segmented<T extends string>({ options, value, onChange, label, className }: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  return (
    <div className={cn('seg', className)} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Card-style checkbox with a title and optional description. */
export function CheckCard({ checked, onChange, title, description, disabled }: {
  checked: boolean
  onChange: (v: boolean) => void
  title: ReactNode
  description?: ReactNode
  disabled?: boolean
}) {
  return (
    <label className={cn('check', checked && 'on', disabled && 'disabled')}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="txt">
        <b>{title}</b>
        {description && <span>{description}</span>}
      </span>
    </label>
  )
}

/** On/off toggle. */
export function Switch({ checked, onChange, label, disabled }: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button type="button" role="switch" className="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} />
  )
}

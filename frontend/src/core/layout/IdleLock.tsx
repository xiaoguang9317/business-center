import { ArrowRight, Lock, LogOut, Timer } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { APP_NAME, IDLE_LOCK_MINUTES, brand } from '@/app/config'
import { BrandIcon } from '@/app/BrandIcon'
import { ApiError } from '@/core/api/client'
import { lastActivity, lockScreen, markActivity, useLocked } from '@/core/auth/lock'
import { useAuth } from '@/core/auth/useAuth'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { intlLocale } from '@/core/i18n/locale'
import { useT } from '@/core/i18n/strings'
import { initials } from '@/core/lib/format'
import { Button } from '@/ui/Button'

const IDLE_MS = IDLE_LOCK_MINUTES * 60_000
const WARN_MS = 30_000
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

/**
 * Locks the screen after IDLE_LOCK_MINUTES without activity in any tab, and
 * renders the lock screen while locked. The app stays mounted underneath
 * (made inert) so unsaved work survives; unlocking needs the password.
 */
export function IdleLock() {
  const locked = useLocked()
  const [warnLeft, setWarnLeft] = useState<number | null>(null)
  const t = useT()

  // record activity; check the idle deadline every second
  useEffect(() => {
    if (locked) return
    const onActivity = () => markActivity()
    for (const ev of ACTIVITY_EVENTS) window.addEventListener(ev, onActivity, { passive: true })
    if (!lastActivity()) markActivity(true)
    const tick = setInterval(() => {
      const idle = Date.now() - lastActivity()
      if (idle >= IDLE_MS) {
        setWarnLeft(null)
        lockScreen()
      } else {
        setWarnLeft(idle >= IDLE_MS - WARN_MS ? Math.ceil((IDLE_MS - idle) / 1000) : null)
      }
    }, 1000)
    return () => {
      for (const ev of ACTIVITY_EVENTS) window.removeEventListener(ev, onActivity)
      clearInterval(tick)
    }
  }, [locked])

  // while locked, make everything else unreachable by mouse and keyboard
  useEffect(() => {
    if (!locked) return
    const others = [...document.body.children].filter((el) => el.id !== 'lock-root') as HTMLElement[]
    others.forEach((el) => (el.inert = true))
    return () => others.forEach((el) => (el.inert = false))
  }, [locked])

  if (locked) return createPortal(<LockScreen />, lockRoot())
  if (warnLeft !== null) {
    return (
      <div className="idle-warn" role="status">
        <Timer size={16} />
        {t('lock.warn', { seconds: warnLeft })}
      </div>
    )
  }
  return null
}

function lockRoot() {
  let el = document.getElementById('lock-root')
  if (!el) {
    el = document.createElement('div')
    el.id = 'lock-root'
    document.body.appendChild(el)
  }
  return el
}

function LockScreen() {
  const auth = useAuth()
  const t = useT()
  const b = brand.useT()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000)
    inputRef.current?.focus()
    return () => clearInterval(timer)
  }, [])

  if (auth.status !== 'authenticated') return null
  const user = auth.user

  const unlock = async (e: FormEvent) => {
    e.preventDefault()
    if (!password) return
    setBusy(true)
    setError(null)
    try {
      await auth.login(user.username, password) // verifies the password and refreshes the session
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? t('lock.wrong') : (err as Error).message)
      setPassword('')
      setBusy(false)
      inputRef.current?.focus()
    }
  }

  return (
    <div className="lock-screen" role="dialog" aria-modal="true" aria-label={t('lock.label')}>
      <div className="lock-top">
        <span className="lock-brand"><BrandIcon />{APP_NAME} <span>{b('product')}</span></span>
        <LanguageSwitch />
      </div>
      <div className="lock-clock">
        <b>{now.toLocaleTimeString(intlLocale(), { hour: 'numeric', minute: '2-digit' })}</b>
        <span>{now.toLocaleDateString(intlLocale(), { weekday: 'long', month: 'long', day: 'numeric' })}</span>
      </div>
      <form className="lock-card" onSubmit={unlock}>
        <div className="avatar lock-avatar">{initials(user.username)}</div>
        <div className="text-center">
          <h2>{user.name || user.username}</h2>
          <p className="flex items-center justify-center gap-1.5"><Lock size={13} /> {t('lock.locked', { app: APP_NAME })}</p>
        </div>
        <div className="lock-input">
          <input
            ref={inputRef}
            type="password"
            className="input"
            placeholder={t('lock.password')}
            autoComplete="current-password"
            aria-label={t('lock.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" variant="primary" icon aria-label={t('lock.unlock')} loading={busy} disabled={!password}>
            <ArrowRight size={18} />
          </Button>
        </div>
        {error && <div className="lock-error" role="alert">{error}</div>}
        <button type="button" className="lock-switch" onClick={() => auth.logout()}>
          <LogOut size={14} /> {t('lock.notYou', { user: user.username })}
        </button>
      </form>
      <p className="lock-foot">{t('lock.foot', { minutes: IDLE_LOCK_MINUTES })}</p>
    </div>
  )
}

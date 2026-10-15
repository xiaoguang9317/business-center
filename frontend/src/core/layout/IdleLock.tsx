import { ArrowLeft, ArrowRight, KeyRound, Lock, LogOut, Smartphone, Timer } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { APP_NAME, IDLE_LOCK_MINUTES, brand } from '@/app/config'
import { BrandIcon } from '@/app/BrandIcon'
import { ApiError } from '@/core/api/client'
import { lastActivity, lockScreen, markActivity, useLocked } from '@/core/auth/lock'
import { isTicketExpired } from '@/core/auth/twoFactor'
import { useAuth } from '@/core/auth/useAuth'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { intlLocale } from '@/core/i18n/locale'
import { useT } from '@/core/i18n/strings'
import { initials } from '@/core/lib/format'
import { Button } from '@/ui/Button'
import { OtpInput, RecoveryCodeInput } from '@/ui/inputs'

const IDLE_MS = IDLE_LOCK_MINUTES * 60_000
const WARN_MS = 30_000
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

/**
 * Locks the screen after IDLE_LOCK_MINUTES without activity in any tab, and
 * renders the lock screen while locked. The app stays mounted underneath
 * (made inert) so unsaved work survives; unlocking needs the password (and,
 * for two-factor users, a code from the authenticator app or a recovery code).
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
  // set once the password was accepted but a second factor is required
  const [ticket, setTicket] = useState<string | null>(null)
  const [useRecovery, setUseRecovery] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [])

  // focus whichever input the current step shows
  useEffect(() => {
    inputRef.current?.focus()
  }, [ticket, useRecovery])

  if (auth.status !== 'authenticated') return null
  const user = auth.user

  const fail = (message: string) => {
    setError(message)
    setBusy(false)
    setTimeout(() => inputRef.current?.focus())
  }

  const backToPassword = (message: string | null = null) => {
    setTicket(null)
    setUseRecovery(false)
    setCode('')
    setPassword('')
    setError(message)
  }

  const unlock = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!ticket) {
      if (!password) return
      setBusy(true)
      setError(null)
      try {
        // verifies the password and refreshes the session (or asks for a code)
        const res = await auth.login(user.username, password)
        if (res.status === 'two-factor') {
          setTicket(res.ticket)
          setPassword('')
          setBusy(false)
        }
      } catch (err) {
        setPassword('')
        fail(err instanceof ApiError && err.status === 401 ? t('lock.wrong') : (err as Error).message)
      }
      return
    }
    if (!code.trim()) return
    setBusy(true)
    setError(null)
    try {
      await auth.loginWith2FA(ticket, code)
    } catch (err) {
      setBusy(false)
      if (isTicketExpired(err)) {
        backToPassword((err as Error).message)
        return
      }
      setCode('')
      fail((err as Error).message)
    }
  }

  const ready = ticket ? !!code.trim() : !!password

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
        {ticket && <p className="lock-hint">{useRecovery ? t('lock.2faRecovery') : t('lock.2fa')}</p>}
        <div className="lock-input">
          {!ticket ? (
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
          ) : useRecovery ? (
            <RecoveryCodeInput ref={inputRef} aria-label={t('lock.recoveryCode')} value={code} onChange={(e) => setCode(e.target.value)} />
          ) : (
            <OtpInput ref={inputRef} aria-label={t('lock.code')} value={code} onValueChange={setCode} />
          )}
          <Button type="submit" variant="primary" icon aria-label={t('lock.unlock')} loading={busy} disabled={!ready}>
            <ArrowRight size={18} />
          </Button>
        </div>
        {error && <div className="lock-error" role="alert">{error}</div>}
        {ticket ? (
          <div className="lock-links">
            <button
              type="button"
              className="lock-switch"
              onClick={() => {
                setUseRecovery((v) => !v)
                setCode('')
                setError(null)
              }}
            >
              {useRecovery ? <><Smartphone size={14} /> {t('lock.useApp')}</> : <><KeyRound size={14} /> {t('lock.useRecovery')}</>}
            </button>
            <button type="button" className="lock-switch" onClick={() => backToPassword()}>
              <ArrowLeft size={14} /> {t('lock.back')}
            </button>
          </div>
        ) : (
          <button type="button" className="lock-switch" onClick={() => auth.logout()}>
            <LogOut size={14} /> {t('lock.notYou', { user: user.username })}
          </button>
        )}
      </form>
      <p className="lock-foot">{t('lock.foot', { minutes: IDLE_LOCK_MINUTES })}</p>
    </div>
  )
}

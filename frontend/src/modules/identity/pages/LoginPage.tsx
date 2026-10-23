import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, ArrowRight, KeyRound, ShieldCheck, Smartphone } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Brand } from '@/core/layout/Brand'
import { Spinner } from '@/ui/Button'
import { ShimmerButton } from '@/ui/magic/ShimmerButton'
import { ShineBorder } from '@/ui/magic/ShineBorder'
import { APP_NAME } from '@/app/config'
import { authConfig } from '@/modules/identity/api/account'
import { isTicketExpired } from '@/core/auth/twoFactor'
import { useAuth } from '@/core/auth/useAuth'
import { OtpInput, RecoveryCodeInput } from '@/ui/inputs'
import { AuthLayout } from '@/modules/identity/components/AuthLayout'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'
import { useT } from '@/modules/identity/i18n'

export function LoginPage() {
  const auth = useAuth()
  const location = useLocation()
  const t = useT()
  const config = useQuery({ queryKey: ['auth-config'], queryFn: authConfig, staleTime: Infinity })
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // set once the password was accepted but a second factor is required
  const [ticket, setTicket] = useState<string | null>(null)

  const notice = auth.status === 'anonymous' ? auth.notice : undefined
  const shownError = error ?? notice ?? null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError(t('login.missing'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await auth.login(username.trim(), password)
      if (res.status === 'two-factor') {
        setTicket(res.ticket)
        setBusy(false)
      }
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  if (ticket) {
    return (
      <AuthLayout title={t('login.2fa.title')}>
        <SecondStep
          ticket={ticket}
          onBack={(message) => {
            setTicket(null)
            setPassword('')
            setError(message ?? null)
          }}
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('login.title')}>
      <form className="auth-form auth-card" onSubmit={submit} noValidate>
        <ShineBorder borderWidth={1} duration={22} shineColor={['#38BDF8', '#3B82F6']} className="opacity-70" />
        <div>
          <Brand asLink={false} className="pb-[22px]! px-0!" />
          <h1>{t('login.welcome')}</h1>
          <p className="sub">{t('login.sub', { app: APP_NAME })}</p>
        </div>
        {shownError && (
          <div className="error-box" role="alert">
            <AlertTriangle size={15} />
            <span>{shownError}</span>
          </div>
        )}
        <div className="field">
          <label htmlFor="username">{t('field.username')}</label>
          <input
            id="username"
            className="input"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            placeholder="userID"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="password">{t('field.password')}</label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <ShimmerButton type="submit" className="h-12 w-full text-[15px]" disabled={busy}>
          {busy ? <><Spinner /> {t('login.busy')}</> : <>{t('login.submit')} <ArrowRight size={15} /></>}
        </ShimmerButton>
        {config.data?.registration ? (
          <p className="auth-foot">
            {t('login.newHere')}{' '}
            <Link to="/register" state={location.state} className="font-medium">
              {t('login.create')}
            </Link>
          </p>
        ) : (
          <p className="auth-foot">{t('login.foot')}</p>
        )}
      </form>
    </AuthLayout>
  )
}

/** Second sign-in step: a code from the authenticator app, or a recovery code. */
function SecondStep({ ticket, onBack }: { ticket: string; onBack: (message?: string) => void }) {
  const auth = useAuth()
  const t = useT()
  const [recovery, setRecovery] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!code.trim()) {
      setError(t('login.2fa.missing'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await auth.loginWith2FA(ticket, code)
    } catch (err) {
      if (isTicketExpired(err)) {
        onBack((err as Error).message)
        return
      }
      setError((err as Error).message)
      setCode('')
      setBusy(false)
      setTimeout(() => inputRef.current?.focus())
    }
  }

  const switchMode = () => {
    setRecovery((v) => !v)
    setCode('')
    setError(null)
  }

  return (
    <form className="auth-form auth-card" onSubmit={submit} noValidate>
        <ShineBorder borderWidth={1} duration={22} shineColor={['#38BDF8', '#3B82F6']} className="opacity-70" />
      <div>
        <Brand asLink={false} className="pb-[22px]! px-0!" />
        <h1 className="flex items-center gap-2.5"><ShieldCheck size={24} className="text-accent" /> {t('login.2fa.title')}</h1>
        <p className="sub">{recovery ? t('login.2fa.subRecovery') : t('login.2fa.sub', { app: APP_NAME })}</p>
      </div>
      {error && (
        <div className="error-box" role="alert">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}
      <div className="field">
        <label htmlFor="otp">{recovery ? t('login.2fa.recovery') : t('login.2fa.code')}</label>
        {recovery ? (
          <RecoveryCodeInput key="recovery" id="otp" ref={inputRef} autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        ) : (
          <OtpInput key="otp" id="otp" ref={inputRef} autoFocus value={code} onValueChange={setCode} />
        )}
      </div>
      <ShimmerButton type="submit" className="h-12 w-full text-[15px]" disabled={busy}>
        {busy ? <><Spinner /> {t('login.2fa.busy')}</> : <>{t('login.2fa.submit')} <ArrowRight size={15} /></>}
      </ShimmerButton>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <button type="button" className="link-btn inline-flex items-center gap-1.5" onClick={() => onBack()}>
          <ArrowLeft size={14} /> {t('login.2fa.back')}
        </button>
        <button type="button" className="link-btn inline-flex items-center gap-1.5" onClick={switchMode}>
          {recovery ? <><Smartphone size={14} /> {t('login.2fa.useApp')}</> : <><KeyRound size={14} /> {t('login.2fa.useRecovery')}</>}
        </button>
      </div>
      <p className="auth-foot">{t('login.2fa.lost')}</p>
    </form>
  )
}

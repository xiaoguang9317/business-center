import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Check, Info } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Brand } from '@/core/layout/Brand'
import { Spinner } from '@/ui/Button'
import { ShimmerButton } from '@/ui/magic/ShimmerButton'
import { ShineBorder } from '@/ui/magic/ShineBorder'
import { Field } from '@/ui/inputs'
import { APP_NAME } from '@/app/config'
import { authConfig } from '@/modules/identity/api/account'
import { cn } from '@/core/lib/cn'
import { useAuth } from '@/core/auth/useAuth'
import { AuthLayout } from '@/modules/identity/components/AuthLayout'
import { passwordProblem } from '@/core/lib/password'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'
import { useT } from '@/modules/identity/i18n'

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/

export function RegisterPage() {
  const auth = useAuth()
  const t = useT()
  const navigate = useNavigate()
  const config = useQuery({ queryKey: ['auth-config'], queryFn: authConfig, staleTime: Infinity })
  const [f, setF] = useState({ username: '', name: '', password: '', confirm: '' })
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: k === 'username' ? e.target.value.toLowerCase().replace(/\s/g, '') : e.target.value }))

  const usernameErr = !USERNAME_RE.test(f.username) ? t('username.rule') : null
  const pwErr = passwordProblem(f.password)
  const confirmErr = f.confirm !== f.password ? t('pw.mismatch') : null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (usernameErr || pwErr || confirmErr) return
    setBusy(true)
    setError(null)
    try {
      await auth.register({ username: f.username, name: f.name.trim(), password: f.password })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  if (config.data && !config.data.registration) {
    return (
      <AuthLayout title={t('register.title')}>
        <div className="auth-form auth-card">
          <ShineBorder borderWidth={1} duration={22} shineColor={['#38BDF8', '#3B82F6']} className="opacity-70" />
          <Brand asLink={false} className="px-0!" />
          <h1>{t('register.closed')}</h1>
          <p className="sub">{t('register.closedSub', { app: APP_NAME })}</p>
          <ShimmerButton type="button" className="h-12 w-full text-[15px]" onClick={() => navigate('/login')}>{t('register.back')}</ShimmerButton>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('register.title')}>
      <form className="auth-form auth-card" onSubmit={submit} noValidate>
        <ShineBorder borderWidth={1} duration={22} shineColor={['#38BDF8', '#3B82F6']} className="opacity-70" />
        <div>
          <Brand asLink={false} className="pb-[22px]! px-0!" />
          <h1>{t('register.heading')}</h1>
          <p className="sub">{t('register.sub', { app: APP_NAME })}</p>
        </div>
        {error && (
          <div className="error-box" role="alert">
            <AlertTriangle size={15} />
            <span>{error}</span>
          </div>
        )}
        <Field label={t('field.username')} htmlFor="r-username" error={touched ? usernameErr : null} hint={t('username.hint')}>
          <input id="r-username" className={cn('input', touched && usernameErr && 'invalid')} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus maxLength={32} value={f.username} onChange={set('username')} />
        </Field>
        <Field label={<>{t('field.fullName')} <span className="muted">{t('common.optional')}</span></>} htmlFor="r-name">
          <input id="r-name" className="input" autoComplete="name" maxLength={120} value={f.name} onChange={set('name')} />
        </Field>
        <Field label={t('field.password')} htmlFor="r-password" error={touched ? pwErr : null}>
          <PasswordInput id="r-password" autoComplete="new-password" className={cn(touched && pwErr && 'invalid')} value={f.password} onChange={set('password')} />
        </Field>
        <Field label={t('register.confirm')} htmlFor="r-confirm" error={touched ? confirmErr : null}>
          <PasswordInput id="r-confirm" autoComplete="new-password" className={cn(touched && confirmErr && 'invalid')} value={f.confirm} onChange={set('confirm')} />
        </Field>
        <ul className="-mt-1 flex flex-col gap-1 text-[12.5px]">
          <Rule ok={!pwErr && !!f.password}>{t('pw.min')}</Rule>
          <Rule ok={!!f.confirm && !confirmErr}>{t('pw.match')}</Rule>
        </ul>
        <ShimmerButton type="submit" className="h-12 w-full text-[15px]" disabled={busy}>
          {busy ? <><Spinner /> {t('register.busy')}</> : <>{t('register.submit')} <ArrowRight size={15} /></>}
        </ShimmerButton>
        <p className="auth-foot flex items-center justify-center gap-1.5">
          <Info size={13} /> <span>{t.rich('register.basicRole', { b: (s) => <b>{s}</b> })}</span>
        </p>
        <p className="auth-foot -mt-2">
          {t('register.have')} <Link to="/login" className="font-medium">{t('register.signIn')}</Link>
        </p>
      </form>
    </AuthLayout>
  )
}

function Rule({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className={cn('flex items-center gap-1.5', ok ? 'text-good' : 'text-muted')}>
      <Check size={13} strokeWidth={ok ? 3 : 2} className={ok ? '' : 'opacity-40'} />
      {children}
    </li>
  )
}

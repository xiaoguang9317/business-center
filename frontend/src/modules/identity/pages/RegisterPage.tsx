import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Check, Info } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Brand } from '@/core/layout/Brand'
import { Button, LinkButton } from '@/ui/Button'
import { Field } from '@/ui/inputs'
import { APP_NAME } from '@/app/config'
import { authConfig } from '@/modules/identity/api/account'
import { cn } from '@/core/lib/cn'
import { useAuth } from '@/core/auth/useAuth'
import { AuthLayout } from '@/modules/identity/components/AuthLayout'
import { passwordProblem } from '@/core/lib/password'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/

export function RegisterPage() {
  const auth = useAuth()
  const config = useQuery({ queryKey: ['auth-config'], queryFn: authConfig, staleTime: Infinity })
  const [f, setF] = useState({ username: '', name: '', password: '', confirm: '' })
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: k === 'username' ? e.target.value.toLowerCase().replace(/\s/g, '') : e.target.value }))

  const usernameErr = !USERNAME_RE.test(f.username) ? '3–32 characters: lowercase letters, digits, . _ -' : null
  const pwErr = passwordProblem(f.password)
  const confirmErr = f.confirm !== f.password ? "Passwords don't match" : null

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
      <AuthLayout title="Create account">
        <div className="auth-form">
          <Brand asLink={false} className="px-0!" />
          <h1>Registration is closed</h1>
          <p className="sub">Accounts on {APP_NAME} are created by an administrator. Ask them for an invite.</p>
          <LinkButton to="/login" variant="primary" size="lg" block>Back to sign in</LinkButton>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create account">
      <form className="auth-form" onSubmit={submit} noValidate>
        <div>
          <Brand asLink={false} className="pb-[22px]! px-0!" />
          <h1>Create your account</h1>
          <p className="sub">Join {APP_NAME}. An administrator decides what you can access.</p>
        </div>
        {error && (
          <div className="error-box" role="alert">
            <AlertTriangle size={15} />
            <span>{error}</span>
          </div>
        )}
        <Field label="Username" htmlFor="r-username" error={touched ? usernameErr : null} hint="Lowercase letters, digits, . _ -">
          <input id="r-username" className={cn('input', touched && usernameErr && 'invalid')} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus maxLength={32} value={f.username} onChange={set('username')} />
        </Field>
        <Field label={<>Full name <span className="muted">(optional)</span></>} htmlFor="r-name">
          <input id="r-name" className="input" autoComplete="name" maxLength={120} value={f.name} onChange={set('name')} />
        </Field>
        <Field label="Password" htmlFor="r-password" error={touched ? pwErr : null}>
          <PasswordInput id="r-password" autoComplete="new-password" className={cn(touched && pwErr && 'invalid')} value={f.password} onChange={set('password')} />
        </Field>
        <Field label="Confirm password" htmlFor="r-confirm" error={touched ? confirmErr : null}>
          <PasswordInput id="r-confirm" autoComplete="new-password" className={cn(touched && confirmErr && 'invalid')} value={f.confirm} onChange={set('confirm')} />
        </Field>
        <ul className="-mt-1 flex flex-col gap-1 text-[12.5px]">
          <Rule ok={!pwErr && !!f.password}>At least 8 characters</Rule>
          <Rule ok={!!f.confirm && !confirmErr}>Passwords match</Rule>
        </ul>
        <Button type="submit" variant="primary" size="lg" block loading={busy} loadingText="Creating account…">
          Create account <ArrowRight size={15} />
        </Button>
        <p className="auth-foot flex items-center justify-center gap-1.5">
          <Info size={13} /> New accounts start with the basic <b>user</b> role.
        </p>
        <p className="auth-foot -mt-2">
          Already have an account? <Link to="/login" className="font-medium">Sign in</Link>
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

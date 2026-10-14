import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Brand } from '@/core/layout/Brand'
import { Button } from '@/ui/Button'
import { APP_NAME } from '@/app/config'
import { authConfig } from '@/modules/identity/api/account'
import { useAuth } from '@/core/auth/useAuth'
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
      await auth.login(username.trim(), password)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={t('login.title')}>
      <form className="auth-form" onSubmit={submit} noValidate>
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
        <Button type="submit" variant="primary" size="lg" block loading={busy} loadingText={t('login.busy')}>
          {t('login.submit')} <ArrowRight size={15} />
        </Button>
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

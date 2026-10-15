import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from '@/core/api/client'
import { t } from '@/core/i18n/strings'
import { clearLock } from './lock'
import type { PermissionKey } from '@/core/auth/permissions'
import type { LoginResponse, LoginResult, TwoFactorChallenge, User } from '@/core/auth/types'
import { AuthContext, type AuthState, type RegisterInput } from '@/core/auth/useAuth'

// How often the signed-in user (roles, permissions, active flag) is refreshed,
// so an admin's changes reach open sessions without a reload.
const REFRESH_MS = 60_000

/** Fills in fields an older or different server may omit, so the UI never crashes on them. */
function normalize(u: User): User {
  return { ...u, roles: u.roles ?? [], permissions: u.permissions ?? [], is_admin: !!u.is_admin, active: u.active ?? true, two_factor: !!u.two_factor }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<AuthState>(() =>
    tokenStore.get() ? { status: 'loading', user: null } : { status: 'anonymous', user: null },
  )

  const logout = useCallback(
    (notice?: string) => {
      // end the session on the server too; fire-and-forget so a slow or
      // failing request never blocks signing out (and a 401 here is moot)
      const token = tokenStore.get()
      if (token) {
        fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {})
      }
      tokenStore.set(null)
      clearLock()
      queryClient.clear()
      setState({ status: 'anonymous', user: null, notice })
    },
    [queryClient],
  )

  // Any 401 on an authenticated call ends the session.
  useEffect(() => {
    setUnauthorizedHandler(() => logout(t('session.ended')))
    return () => setUnauthorizedHandler(null)
  }, [logout])

  // Restore the session from a stored token.
  useEffect(() => {
    if (state.status !== 'loading') return
    api<User>('/api/auth/me')
      .then((user) => setState({ status: 'authenticated', user: normalize(user) }))
      .catch(() => setState((s) => (s.status === 'loading' ? { status: 'anonymous', user: null } : s)))
  }, [state.status])

  // Keep roles/permissions fresh while signed in.
  const signedIn = state.status === 'authenticated'
  useEffect(() => {
    if (!signedIn) return
    const refresh = () =>
      api<User>('/api/auth/me')
        .then((user) => setState((s) => (s.status === 'authenticated' ? { status: 'authenticated', user: normalize(user) } : s)))
        .catch(() => {}) // a 401 is handled by the unauthorized handler
    const timer = setInterval(refresh, REFRESH_MS)
    const onFocus = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [signedIn])

  const setSession = useCallback((res: LoginResponse) => {
    tokenStore.set(res.token)
    setState({ status: 'authenticated', user: normalize(res.user) })
  }, [])

  const login = useCallback(
    async (username: string, password: string): Promise<LoginResult> => {
      const res = await api<LoginResponse | TwoFactorChallenge>('/api/auth/login', { method: 'POST', body: { username, password } })
      if ('two_factor_required' in res) return { status: 'two-factor', ticket: res.ticket }
      setSession(res)
      clearLock() // a successful sign-in (also from the lock screen) unlocks
      return { status: 'signed-in' }
    },
    [setSession],
  )

  const loginWith2FA = useCallback(
    async (ticket: string, code: string) => {
      setSession(await api<LoginResponse>('/api/auth/login/2fa', { method: 'POST', body: { ticket, code } }))
      clearLock()
    },
    [setSession],
  )

  const register = useCallback(
    async (input: RegisterInput) => {
      setSession(await api<LoginResponse>('/api/auth/register', { method: 'POST', body: input }))
    },
    [setSession],
  )

  const setUser = useCallback((user: User) => {
    setState((s) => (s.status === 'authenticated' ? { status: 'authenticated', user: normalize(user) } : s))
  }, [])

  const perms = state.user?.permissions
  const can = useCallback((...want: PermissionKey[]) => !!perms && want.some((p) => perms.includes(p)), [perms])

  const value = useMemo(
    () => ({ ...state, login, loginWith2FA, register, logout, setSession, setUser, can }),
    [state, login, loginWith2FA, register, logout, setSession, setUser, can],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

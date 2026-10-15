import { createContext, useContext } from 'react'
import type { PermissionKey } from '@/core/auth/permissions'
import type { LoginResponse, LoginResult, User } from '@/core/auth/types'

export type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'anonymous'; user: null; notice?: string }
  | { status: 'authenticated'; user: User }

export type RegisterInput = { username: string; name: string; password: string }

export type AuthContextValue = AuthState & {
  /** Password step. Resolves `two-factor` with a ticket when the user must also enter a code. */
  login: (username: string, password: string) => Promise<LoginResult>
  /** Second step: a 6-digit authenticator code or a recovery code, with the ticket from login(). */
  loginWith2FA: (ticket: string, code: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: (notice?: string) => void
  /** store a fresh session (e.g. after a password change) */
  setSession: (res: LoginResponse) => void
  /** replace the cached user (e.g. after a profile edit) */
  setUser: (user: User) => void
  /** true if the user holds any of the given permissions */
  can: (...perms: PermissionKey[]) => boolean
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

/** Permission check for the signed-in user: `const can = useCan(); can(P.LicensesCreate)`. */
export function useCan() {
  return useAuth().can
}

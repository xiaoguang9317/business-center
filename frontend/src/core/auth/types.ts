// The signed-in user, as returned by /api/auth/me and the login endpoints.

export type RoleRef = { id: string; name: string }

export type User = {
  id: string
  username: string
  name: string
  active: boolean
  roles: RoleRef[]
  /** effective permissions (admins get every permission) */
  permissions: string[]
  is_admin: boolean
  /** authenticator-app codes are required at sign-in */
  two_factor: boolean
  /** uploaded picture (imageUrl), null = initials */
  avatar_id: string | null
  created_at: string
  updated_at: string
}

export type LoginResponse = {
  token: string
  /** null: sessions don't expire */
  expires_at: string | null
  user: User
}

/** What /api/auth/login returns when the password is right but a second factor is needed. */
export type TwoFactorChallenge = {
  two_factor_required: true
  /** short-lived (5 min) proof of the password step; not a session token */
  ticket: string
}

/** Outcome of the password step: signed in, or a code is needed next. */
export type LoginResult = { status: 'signed-in' } | { status: 'two-factor'; ticket: string }

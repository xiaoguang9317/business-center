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
  created_at: string
  updated_at: string
}

export type LoginResponse = {
  token: string
  expires_at: string
  user: User
}

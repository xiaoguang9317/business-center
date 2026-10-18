// Identity module API shapes.

export type { LoginResponse, RoleRef, User } from '@/core/auth/types'

export type Role = {
  id: string
  name: string
  description: string
  permissions: string[]
  is_system: boolean
  is_admin: boolean
  user_count: number
  created_at: string
}

export type Permission = {
  key: string
  group: string
  label: string
  description: string
}

/** A sign-in session (one per signed-in browser or device). */
export type Session = {
  id: string
  user_id: string
  username: string
  name: string
  created_at: string
  last_seen_at: string
  /** null = never (sessions last until signed out or revoked) */
  expires_at: string | null
  ip: string
  user_agent: string
  /** the session making the request (this browser) */
  current: boolean
}

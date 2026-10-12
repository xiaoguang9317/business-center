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

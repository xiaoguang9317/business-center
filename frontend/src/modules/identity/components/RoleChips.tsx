import { Crown } from 'lucide-react'
import type { RoleRef } from '@/modules/identity/types'

export function RoleChips({ roles }: { roles: RoleRef[] }) {
  if (!roles.length) return <span className="muted text-[12.5px]">No role</span>
  return (
    <span className="inline-flex flex-wrap gap-1">
      {roles.map((r) => (
        <span key={r.id} className={r.name === 'admin' ? 'role-chip admin' : 'role-chip'}>
          {r.name === 'admin' && <Crown />}
          {r.name}
        </span>
      ))}
    </span>
  )
}

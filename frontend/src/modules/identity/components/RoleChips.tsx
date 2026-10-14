import { Crown } from 'lucide-react'
import { roleLabel } from '@/core/i18n/strings'
import { useT } from '@/modules/identity/i18n'
import type { RoleRef } from '@/modules/identity/types'

export function RoleChips({ roles }: { roles: RoleRef[] }) {
  const t = useT()
  if (!roles.length) return <span className="muted text-[12.5px]">{t('common.noRole')}</span>
  return (
    <span className="inline-flex flex-wrap gap-1">
      {roles.map((r) => (
        <span key={r.id} className={r.name === 'admin' ? 'role-chip admin' : 'role-chip'}>
          {r.name === 'admin' && <Crown />}
          {roleLabel(r.name)}
        </span>
      ))}
    </span>
  )
}

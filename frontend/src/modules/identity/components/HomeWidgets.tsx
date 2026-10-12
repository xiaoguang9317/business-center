import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Users } from 'lucide-react'
import { nf } from '@/core/lib/format'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { usersQuery } from '@/modules/identity/api/admin'

/** Team size KPI for admins. */
export function TeamKpi() {
  const { data: users } = useQuery(usersQuery)
  const [weekAgo] = useState(() => Date.now() - 7 * 86400_000)
  if (!users) return <KpiSkeleton />
  const active = users.filter((u) => u.active).length
  const recent = users.filter((u) => new Date(u.created_at).getTime() > weekAgo).length
  return (
    <Kpi
      icon={Users}
      label="Team members"
      value={nf.format(users.length)}
      hint={<><b>{active}</b> active{recent ? <> · <b className="text-good">+{recent}</b> this week</> : null}</>}
      to="/admin/users"
    />
  )
}

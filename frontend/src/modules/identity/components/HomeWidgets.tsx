import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Users } from 'lucide-react'
import { nf } from '@/core/lib/format'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { usersQuery } from '@/modules/identity/api/admin'
import { useT } from '@/modules/identity/i18n'

/** Team size KPI for admins. */
export function TeamKpi() {
  const { data: users } = useQuery(usersQuery)
  const t = useT()
  const [weekAgo] = useState(() => Date.now() - 7 * 86400_000)
  if (!users) return <KpiSkeleton />
  const active = users.filter((u) => u.active).length
  const recent = users.filter((u) => new Date(u.created_at).getTime() > weekAgo).length
  return (
    <Kpi
      icon={Users}
      label={t('kpi.team')}
      value={nf.format(users.length)}
      hint={<>{t.rich('kpi.active', { b: (s) => <b>{s}</b> }, { count: active })}{recent ? <> · {t.rich('kpi.week', { b: (s) => <b className="text-good">{s}</b> }, { count: recent })}</> : null}</>}
      to="/admin/users"
    />
  )
}

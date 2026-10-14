import { ShieldX } from 'lucide-react'
import type { ReactNode } from 'react'
import { LinkButton } from '@/ui/Button'
import { Card, EmptyState } from '@/ui/display'
import type { PermissionKey } from '@/core/auth/permissions'
import { useCan } from '@/core/auth/useAuth'
import { useT } from '@/core/i18n/strings'
import { PageHeader } from '@/core/layout/PageHeader'

/** Renders children only for users holding any of `perms`; otherwise a "no access" page. */
export function RequirePermission({ perms, children }: { perms: PermissionKey[]; children: ReactNode }) {
  const can = useCan()
  if (can(...perms)) return children
  return <NoAccess />
}

export function NoAccess() {
  const t = useT()
  return (
    <>
      <PageHeader title={t('noAccess.title')} />
      <Card>
        <EmptyState icon={ShieldX} title={t('noAccess.heading')} action={<LinkButton to="/" variant="primary">{t('common.goHome')}</LinkButton>}>
          {t('noAccess.body')}
        </EmptyState>
      </Card>
    </>
  )
}

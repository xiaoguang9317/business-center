import { ShieldX } from 'lucide-react'
import type { ReactNode } from 'react'
import { LinkButton } from '@/ui/Button'
import { Card, EmptyState } from '@/ui/display'
import type { PermissionKey } from '@/core/auth/permissions'
import { useCan } from '@/core/auth/useAuth'
import { PageHeader } from '@/core/layout/PageHeader'

/** Renders children only for users holding any of `perms`; otherwise a "no access" page. */
export function RequirePermission({ perms, children }: { perms: PermissionKey[]; children: ReactNode }) {
  const can = useCan()
  if (can(...perms)) return children
  return <NoAccess />
}

export function NoAccess() {
  return (
    <>
      <PageHeader title="No access" />
      <Card>
        <EmptyState icon={ShieldX} title="You don't have access to this page" action={<LinkButton to="/" variant="primary">Go home</LinkButton>}>
          Your role doesn&apos;t include this permission. Ask an administrator if you need it.
        </EmptyState>
      </Card>
    </>
  )
}

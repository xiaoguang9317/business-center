import { Compass } from 'lucide-react'
import { PageHeader } from '@/core/layout/PageHeader'
import { LinkButton } from '@/ui/Button'
import { Card, EmptyState } from '@/ui/display'

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Card>
        <EmptyState icon={Compass} title="Nothing here" action={<LinkButton to="/" variant="primary">Go to dashboard</LinkButton>}>
          The page you were looking for doesn&apos;t exist or has moved.
        </EmptyState>
      </Card>
    </>
  )
}

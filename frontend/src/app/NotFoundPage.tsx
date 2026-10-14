import { Compass } from 'lucide-react'
import { useT } from '@/core/i18n/strings'
import { PageHeader } from '@/core/layout/PageHeader'
import { LinkButton } from '@/ui/Button'
import { Card, EmptyState } from '@/ui/display'

export function NotFoundPage() {
  const t = useT()
  return (
    <>
      <PageHeader title={t('notFound.title')} />
      <Card>
        <EmptyState icon={Compass} title={t('notFound.heading')} action={<LinkButton to="/" variant="primary">{t('notFound.action')}</LinkButton>}>
          {t('notFound.body')}
        </EmptyState>
      </Card>
    </>
  )
}

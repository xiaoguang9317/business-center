import { Copy, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { useCopy } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { BorderBeam } from '@/ui/magic/BorderBeam'
import { MagicCard } from '@/ui/magic/MagicCard'

export function CopyButton({ text, label, children, size = 'sm', variant = 'ghost', className }: {
  text: string
  label: string
  children?: ReactNode
  size?: 'sm' | 'md'
  variant?: 'ghost' | 'default' | 'primary'
  className?: string
}) {
  const copy = useCopy()
  const t = useT()
  return (
    <Button
      size={size}
      variant={variant}
      icon={!children}
      className={className}
      aria-label={children ? undefined : t('copy.aria', { label: t.locale === 'en' ? label.toLowerCase() : label })}
      title={children ? undefined : t('common.copy')}
      onClick={(e) => {
        e.stopPropagation()
        copy(text, label)
      }}
    >
      <Copy size={15} />
      {children}
    </Button>
  )
}

/** Monospace block with a copy button in the corner. */
export function CodeBox({ text, label, wrap, className }: { text: string; label: string; wrap?: boolean; className?: string }) {
  return (
    <div className={cn('codebox', wrap && 'wrap', className)}>
      {text}
      <CopyButton text={text} label={label} className="copy-abs" />
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action, className }: {
  icon: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('empty', className)}>
      <div className="art">
        <Icon />
      </div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

/**
 * A card. `spotlight` makes it a Magic UI spotlight card (the border lights up
 * and a glow follows the pointer); `beam` adds a slow beam of light travelling
 * round its edge.
 */
export function Card({ children, className, as: Tag = 'section', spotlight, beam }: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
  spotlight?: boolean
  beam?: boolean
}) {
  if (spotlight || beam) {
    return (
      <MagicCard className={cn('card', className)} overlay={beam && <BorderBeam size={160} duration={14} borderWidth={1.5} />}>
        {children}
      </MagicCard>
    )
  }
  return <Tag className={cn('card', className)}>{children}</Tag>
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card-head">
      <div>
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

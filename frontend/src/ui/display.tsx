import { Copy, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { useCopy } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'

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

export function Card({ children, className, as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' }) {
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

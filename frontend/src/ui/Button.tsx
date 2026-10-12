import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/core/lib/cn'

type Variant = 'default' | 'primary' | 'danger' | 'ghost'
type Size = 'sm' | 'md' | 'lg'

type Common = {
  variant?: Variant
  size?: Size
  icon?: boolean // square, icon-only
  block?: boolean
}

function classes({ variant = 'default', size = 'md', icon, block }: Common, extra?: string) {
  return cn(
    'btn',
    variant !== 'default' && variant,
    size !== 'md' && size,
    icon && 'icon',
    block && 'btn-block',
    extra,
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('spinner', className)} aria-hidden="true" />
}

type ButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; loadingText?: ReactNode }

export function Button({ variant, size, icon, block, loading, loadingText, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={classes({ variant, size, icon, block }, className)} disabled={disabled || loading} {...rest}>
      {loading ? (
        <>
          <Spinner />
          {loadingText}
        </>
      ) : (
        children
      )}
    </button>
  )
}

export function LinkButton({ variant, size, icon, block, className, ...rest }: Common & LinkProps) {
  return <Link className={classes({ variant, size, icon, block }, className)} {...rest} />
}

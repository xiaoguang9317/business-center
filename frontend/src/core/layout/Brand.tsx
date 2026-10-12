import { Link } from 'react-router'
import { APP_NAME, BrandIcon } from '@/app/config'
import { cn } from '@/core/lib/cn'

export function Brand({ className, asLink = true }: { className?: string; asLink?: boolean }) {
  const inner = (
    <>
      <span className="brand-mark">
        <BrandIcon />
      </span>
      {APP_NAME}
    </>
  )
  return asLink ? (
    <Link to="/" className={cn('brand no-underline hover:no-underline', className)}>
      {inner}
    </Link>
  ) : (
    <div className={cn('brand', className)}>{inner}</div>
  )
}

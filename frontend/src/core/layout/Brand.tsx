import { Link } from 'react-router'
import { APP_NAME, brand } from '@/app/config'
import { BrandIcon } from '@/app/BrandIcon'
import { cn } from '@/core/lib/cn'

export function Brand({ className, asLink = true }: { className?: string; asLink?: boolean }) {
  const t = brand.useT()
  const inner = (
    <>
      <span className="brand-mark">
        <BrandIcon />
      </span>
      <span className="brand-name">{APP_NAME}</span>
      <span className="brand-sub">{t('product')}</span>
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

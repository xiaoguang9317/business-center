import { Languages } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { LOCALES, setLocale, useLocale } from './locale'

/** EN / 中 toggle. */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale()
  return (
    <div className={cn('lang-switch', className)} role="group" aria-label="Language / 语言">
      <Languages size={14} aria-hidden="true" />
      {LOCALES.map((l) => (
        <button key={l.value} type="button" lang={l.value === 'zh' ? 'zh-CN' : 'en'} aria-pressed={locale === l.value} title={l.label} onClick={() => setLocale(l.value)}>
          {l.short}
        </button>
      ))}
    </div>
  )
}

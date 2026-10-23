import { Moon, Sun } from 'lucide-react'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { useTheme } from './useTheme'

/** Round light / dark toggle (sun ↔ moon, the icon turns as it swaps); sits next to the language switch. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const t = useT()
  const label = theme === 'dark' ? t('menu.light') : t('menu.dark')
  return (
    <button type="button" className={cn('theme-switch', className)} onClick={toggle} aria-label={label} title={label}>
      <span key={theme} className="theme-switch-icon" aria-hidden="true">
        {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      </span>
    </button>
  )
}

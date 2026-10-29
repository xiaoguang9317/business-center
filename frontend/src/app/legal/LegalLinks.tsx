import { useLocale } from '@/core/i18n/locale'
import { LANGS } from './content'

/**
 * Links to the public pages for the foot of the sign-in pages. Those pages are
 * static HTML outside the React app (see static-pages.ts), so these are plain
 * links that load them.
 */
export function LegalLinks({ className = 'legal-links' }: { className?: string }) {
  const nav = LANGS[useLocale()].ui.nav
  return (
    <nav className={className}>
      <a href="/about">{nav.about}</a>
      <span aria-hidden="true">·</span>
      <a href="/privacy">{nav.privacy}</a>
      <span aria-hidden="true">·</span>
      <a href="/terms">{nav.terms}</a>
    </nav>
  )
}

import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { APP_NAME } from '@/app/config'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { useLocale } from '@/core/i18n/locale'
import { Brand } from '@/core/layout/Brand'
import { ThemeSwitch } from '@/core/theme/ThemeSwitch'
import { CONTACT_EMAIL, legal, UPDATED } from './content'

const UI = {
  en: { updated: 'Last updated', contact: 'Contact', contactText: 'Questions, or a request to see or delete your data:', back: 'Back to sign in', privacy: 'Privacy Policy', terms: 'Terms of Service' },
  zh: { updated: '最后更新', contact: '联系我们', contactText: '如有疑问，或需要查看、删除你的数据，请联系：', back: '返回登录', privacy: '隐私政策', terms: '服务条款' },
}

/**
 * The public privacy policy and terms of service. They open without signing
 * in (Google's OAuth verification checks them) and the text can be selected.
 */
export function LegalPage({ doc }: { doc: 'privacy' | 'terms' }) {
  const locale = useLocale()
  const page = legal(locale)[doc]
  const ui = UI[locale]

  useEffect(() => {
    document.title = `${page.title} · ${APP_NAME}`
  }, [page.title])

  return (
    <div className="legal">
      <header className="legal-top">
        <Brand asLink={false} />
        <div className="legal-tools">
          <ThemeSwitch />
          <LanguageSwitch />
        </div>
      </header>
      <article className="legal-doc selectable">
        <Link to="/login" className="legal-back"><ArrowLeft size={15} /> {ui.back}</Link>
        <h1>{page.title}</h1>
        <p className="legal-date">{ui.updated}: {UPDATED}</p>
        <p>{page.intro}</p>
        {page.sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p?.map((p) => <p key={p}>{p}</p>)}
            {s.li && <ul>{s.li.map((li) => <li key={li}>{li}</li>)}</ul>}
          </section>
        ))}
        <section>
          <h2>{ui.contact}</h2>
          <p>{ui.contactText} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
        </section>
      </article>
      <LegalLinks />
    </div>
  )
}

/** The two links, for the foot of the sign-in pages and the legal pages themselves. */
export function LegalLinks({ className = 'legal-links' }: { className?: string }) {
  const ui = UI[useLocale()]
  return (
    <nav className={className}>
      <Link to="/privacy">{ui.privacy}</Link>
      <span aria-hidden="true">·</span>
      <Link to="/terms">{ui.terms}</Link>
    </nav>
  )
}

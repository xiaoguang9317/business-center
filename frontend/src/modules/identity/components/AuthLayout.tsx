import { Layers, Lock, ShieldCheck } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { APP_NAME, brand } from '@/app/config'
import wordmarkUrl from '@/assets/brand/wordmark.webp'
import { useAuth } from '@/core/auth/useAuth'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { Brand } from '@/core/layout/Brand'
import { Meteors } from '@/ui/magic/Meteors'
import { Particles } from '@/ui/magic/Particles'

/** Two-panel layout shared by sign-in and registration. Signed-in users are sent on. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const auth = useAuth()
  const location = useLocation()
  const t = brand.useT()

  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`
  }, [title])

  if (auth.status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && !['/login', '/register'].includes(from) ? from : '/'} replace />
  }

  return (
    <div className="auth">
      <section className="auth-art" aria-hidden="true">
        {/* Magic UI: drifting particles and falling meteors over the dark art panel */}
        <Particles quantity={110} ease={80} size={0.5} color="#7DD3FC" className="-z-1" />
        <div className="auth-meteors"><Meteors number={16} /></div>
        <Brand asLink={false} className="text-white!" />
        <div>
          <img className="auth-wordmark" src={wordmarkUrl} alt="" draggable={false} />
          <p className="auth-pinyin">{APP_NAME} · {t('pinyin')}</p>
          <h2>
            {t('tagline.1')}<br />
            <span>{t('tagline.2')}</span>
          </h2>
          <p className="lead">{t('meaning')}</p>
        </div>
        <div className="facts">
          <span><Layers size={15} /> {t('fact.modular')}</span>
          <span><Lock size={15} /> {t('fact.roles')}</span>
          <span><ShieldCheck size={15} /> {t('fact.secure')}</span>
        </div>
      </section>
      <section className="auth-form-side">
        <LanguageSwitch className="auth-lang" />
        {children}
      </section>
    </div>
  )
}

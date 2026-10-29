import { Layers, Lock, ShieldCheck } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { APP_NAME, brand } from '@/app/config'
import { LegalLinks } from '@/app/legal/LegalLinks'
import wordmarkUrl from '@/assets/brand/wordmark.webp'
import { useAuth } from '@/core/auth/useAuth'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { Brand } from '@/core/layout/Brand'
import { ThemeSwitch } from '@/core/theme/ThemeSwitch'
import { useTheme } from '@/core/theme/useTheme'
import { Meteors } from '@/ui/magic/Meteors'
import { AnimatedShinyText } from '@/ui/magic/AnimatedShinyText'
import { Particles } from '@/ui/magic/Particles'
import { TextAnimate } from '@/ui/magic/TextAnimate'

/**
 * Sign-in and registration: one scene — a night sky in dark mode, a bright
 * sky in light mode (particles and the odd shooting star); on the left the wordmark in slowly turning rings and the owner's
 * creed — 成功者绝不放弃，放弃者绝不成功。— blurring in line by line with a
 * shine sweeping across (Magic UI Text Animate + Animated Shiny Text); the
 * form on the right. Signed-in users are sent on.
 */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const auth = useAuth()
  const location = useLocation()
  const t = brand.useT()
  const dark = useTheme().theme === 'dark'

  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`
  }, [title])

  if (auth.status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && !['/login', '/register'].includes(from) ? from : '/'} replace />
  }

  return (
    <div className="auth">
      <div className="auth-bg" aria-hidden="true">
        <Particles quantity={90} ease={90} staticity={70} size={dark ? 0.35 : 0.5} color={dark ? '#BAE6FD' : '#2563EB'} />
        <div className="auth-meteors"><Meteors number={7} minDelay={0} maxDelay={14} minDuration={8} maxDuration={16} angle={210} /></div>
      </div>

      <section className="auth-art" aria-hidden="true">
        <Brand asLink={false} />
        <div className="auth-orbit">
          <svg className="auth-rings" viewBox="0 0 520 520">
            <circle cx="260" cy="260" r="150" />
            <circle cx="260" cy="260" r="235" />
          </svg>
          <img className="auth-wordmark" src={wordmarkUrl} alt="" draggable={false} />
        </div>
        <div className="auth-creed">
          <p className="auth-pinyin">{t('motto.label')}</p>
          <h2 lang="zh-CN">
            <TextAnimate
              delay={0.3}
              lines={[
                <AnimatedShinyText key="1" delay={2.2}>{t('motto.1')}</AnimatedShinyText>,
                <AnimatedShinyText key="2" delay={2.6}>{t('motto.2')}</AnimatedShinyText>,
              ]}
            />
          </h2>
          {t('motto.translation') && (
            <TextAnimate delay={1.3} className="auth-translation" lines={[`“${t('motto.translation')}”`]} />
          )}
          <p className="lead">{t('meaning')}</p>
        </div>
        <div className="facts">
          <span><Layers size={15} /> {t('fact.modular')}</span>
          <span><Lock size={15} /> {t('fact.roles')}</span>
          <span><ShieldCheck size={15} /> {t('fact.secure')}</span>
        </div>
      </section>
      <section className="auth-form-side">
        <div className="auth-lang">
          <ThemeSwitch />
          <LanguageSwitch />
        </div>
        {children}
        <LegalLinks className="legal-links auth-legal" />
      </section>
    </div>
  )
}

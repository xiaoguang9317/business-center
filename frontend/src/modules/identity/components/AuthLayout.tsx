import { BriefcaseBusiness, KeyRound, Layers, Lock, PhoneCall, ShieldCheck, Ticket, Users } from 'lucide-react'
import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { APP_NAME, brand } from '@/app/config'
import wordmarkUrl from '@/assets/brand/wordmark.webp'
import { useAuth } from '@/core/auth/useAuth'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { Brand } from '@/core/layout/Brand'
import { Meteors } from '@/ui/magic/Meteors'
import { OrbitingCircles } from '@/ui/magic/OrbitingCircles'
import { Particles } from '@/ui/magic/Particles'

// the apps that orbit the wordmark — "all under heaven, in one place" (each in its app colour)
const APPS = [
  { icon: PhoneCall, c: ['#FF9A62', '#E2543A'] },
  { icon: BriefcaseBusiness, c: ['#34D399', '#0E9F6E'] },
  { icon: Ticket, c: ['#A78BFA', '#6D4AE0'] },
  { icon: KeyRound, c: ['#60A5FA', '#2563EB'] },
  { icon: Users, c: ['#2DD4BF', '#0F8B82'] },
]
const GUARDS = [ShieldCheck, Lock, Layers]

/**
 * Sign-in and registration: one dark scene (particles and the odd shooting
 * star), the brand on the left with the apps orbiting the wordmark (Magic UI
 * Orbiting Circles), the form on the right. Signed-in users are sent on.
 */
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
      <div className="auth-bg" aria-hidden="true">
        <Particles quantity={90} ease={90} staticity={70} size={0.35} color="#BAE6FD" />
        <div className="auth-meteors"><Meteors number={7} minDelay={0} maxDelay={14} minDuration={8} maxDuration={16} angle={210} /></div>
      </div>

      <section className="auth-art" aria-hidden="true">
        <Brand asLink={false} className="text-white!" />
        <div className="auth-orbit">
          <OrbitingCircles radius={150} duration={36} iconSize={46}>
            {APPS.map(({ icon: Icon, c }, i) => (
              <span key={i} className="orbit-app" style={{ '--a': c[0], '--b': c[1] } as CSSProperties}><Icon size={20} /></span>
            ))}
          </OrbitingCircles>
          <OrbitingCircles radius={235} duration={54} iconSize={34} reverse>
            {GUARDS.map((Icon, i) => (
              <span key={i} className="orbit-guard"><Icon size={15} /></span>
            ))}
          </OrbitingCircles>
          <img className="auth-wordmark" src={wordmarkUrl} alt="" draggable={false} />
        </div>
        <div>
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

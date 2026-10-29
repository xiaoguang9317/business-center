import { Hourglass, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { APP_NAME } from '@/app/config'
import { useAuth } from '@/core/auth/useAuth'
import { useNavigation, useVisibleModules } from '@/core/layout/useNavigation'
import { LinkButton } from '@/ui/Button'
import { Card, EmptyState } from '@/ui/display'
import { intlLocale } from '@/core/i18n/locale'
import { useTheme } from '@/core/theme/useTheme'
import { BorderBeam } from '@/ui/magic/BorderBeam'
import { Particles } from '@/ui/magic/Particles'
import { RetroGrid } from '@/ui/magic/RetroGrid'
import { MAGIC } from '@/ui/magic/utils'
import { useT } from './i18n'
import { KpiStage } from './KpiStage'

function greetingKey(hour: number) {
  if (hour < 5) return 'greeting.evening' as const
  if (hour < 12) return 'greeting.morning' as const
  if (hour < 18) return 'greeting.afternoon' as const
  return 'greeting.evening' as const
}

/** "/" — business overview assembled from every module the user can use. */
export function HomePage() {
  const auth = useAuth()
  const all = useNavigation()
  const modules = useVisibleModules()
  // a live clock: the time ticks every second, the greeting follows the hour
  const [now, setNow] = useState(() => new Date())
  const t = useT()
  const dark = useTheme().theme === 'dark'
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    document.title = `${t('title')} · ${APP_NAME}`
  }, [t])

  if (auth.status !== 'authenticated') return null
  const user = auth.user
  const stats = all.flatMap((m) => m.widgets.filter((w) => w.kind === 'stat'))
  const panels = all.flatMap((m) => m.widgets.filter((w) => w.kind === 'panel'))
  const quick = all.flatMap((m) => m.commands.filter((c) => c.quick))

  return (
    <>
      <section className="hero">
        {/* Magic UI: a retro grid floor, particles that lean toward the pointer, a beam around the edge */}
        <div className="hero-fx" aria-hidden="true">
          <span className="orb o1" />
          <span className="orb o3" />
          <RetroGrid className="hero-retro" angle={68} cellSize={48} opacity={dark ? 0.55 : 0.45} />
          <Particles className="hero-particles" quantity={70} ease={70} size={0.45} color={dark ? '#7DD3FC' : '#2563EB'} />
        </div>
        <BorderBeam size={140} duration={11} colorFrom={MAGIC.cyan} colorTo={MAGIC.blue} borderWidth={1.5} />
        <div className="date">
          <span className="hero-live" aria-hidden="true" />
          {now.toLocaleDateString(intlLocale(t.locale), { weekday: 'long', month: 'long', day: 'numeric' })}
          <span className="sep" aria-hidden="true">·</span>
          <time className="clock" dateTime={now.toISOString()}>
            {now.toLocaleTimeString(intlLocale(t.locale), { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </time>
        </div>
        <h1 className="metal-text">{t(greetingKey(now.getHours()), { name: user.name || user.username })}</h1>
        <p>
          {modules.length
            ? t('subtitle', { company: APP_NAME })
            : t('subtitle.noAccess')}
        </p>
        {quick.length > 0 && (
          <div className="hero-actions">
            {quick.map((c) => (
              <Link key={c.id} to={c.to} className="btn-glass">
                <c.icon size={15} /> {c.label}
              </Link>
            ))}
          </div>
        )}
      </section>

      {stats.length > 0 && <KpiStage widgets={stats} />}

      {modules.length === 0 ? (
        <Card>
          <EmptyState
            icon={Hourglass}
            title={t('waiting.title')}
            action={<LinkButton to="/account"><UserRound size={15} /> {t('waiting.account')}</LinkButton>}
          >
            {t('waiting.body')}
          </EmptyState>
        </Card>
      ) : (
        <>
          {panels.length > 0 && (
            <section>
              <div className="section-head">
                <h2>{t('activity')}</h2>
              </div>
              <div className="home-panels">
                {panels.map((w) => <w.component key={w.id} />)}
              </div>
            </section>
          )}
        </>
      )}
    </>
  )
}

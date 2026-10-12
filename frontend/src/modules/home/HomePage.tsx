import { ArrowRight, Hourglass, Plus, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { APP_NAME } from '@/app/config'
import { useAuth } from '@/core/auth/useAuth'
import { gradient, useNavigation, useVisibleModules } from '@/core/layout/useNavigation'
import { LinkButton } from '@/ui/Button'
import { Card, EmptyState } from '@/ui/display'

function greeting(hour: number) {
  if (hour < 5) return 'Good evening'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "/" — business overview assembled from every module the user can use. */
export function HomePage() {
  const auth = useAuth()
  const all = useNavigation()
  const modules = useVisibleModules()
  const [now] = useState(() => new Date())

  useEffect(() => {
    document.title = `Home · ${APP_NAME}`
  }, [])

  if (auth.status !== 'authenticated') return null
  const user = auth.user
  const stats = all.flatMap((m) => m.widgets.filter((w) => w.kind === 'stat'))
  const panels = all.flatMap((m) => m.widgets.filter((w) => w.kind === 'panel'))
  const quick = all.flatMap((m) => m.commands.filter((c) => c.quick))

  return (
    <>
      <section className="hero">
        <div className="date">{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1>{greeting(now.getHours())}, {user.name || user.username}</h1>
        <p>
          {modules.length
            ? `Here's what's happening across your ${APP_NAME}.`
            : 'Your account is ready. An administrator will grant you access to the apps you need.'}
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

      {stats.length > 0 && (
        <div className="kpis">
          {stats.map((w) => <w.component key={w.id} />)}
        </div>
      )}

      {modules.length === 0 ? (
        <Card>
          <EmptyState
            icon={Hourglass}
            title="Waiting for access"
            action={<LinkButton to="/account"><UserRound size={15} /> Account settings</LinkButton>}
          >
            Your role doesn&apos;t include any apps yet. Ask an administrator to assign you a role.
          </EmptyState>
        </Card>
      ) : (
        <div className={panels.length ? 'home-grid' : undefined}>
          <section>
            <div className="section-head">
              <h2>Your apps</h2>
              <span>{modules.length} available</span>
            </div>
            <div className="apps">
              {modules.map((m) => (
                <div key={m.id} className="card app-tile">
                  <Link to={m.nav[0].to} className="top text-inherit no-underline hover:no-underline">
                    <span className="app-icon" style={{ background: gradient(m.color), ['--glow' as string]: m.color[1] }}>
                      <m.icon size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3>{m.name} <ArrowRight size={14} className="text-muted" /></h3>
                      <p>{m.description}</p>
                    </div>
                  </Link>
                  <div className="app-links">
                    {m.nav.slice(0, 4).map((n) => (
                      <Link key={n.to} to={n.to}><n.icon size={13} /> {n.label}</Link>
                    ))}
                  </div>
                </div>
              ))}
              {user.is_admin && (
                <div className="card app-tile ghost">
                  <span className="app-icon"><Plus size={20} /></span>
                  <div>
                    <h3 className="justify-center">Room for more</h3>
                    <p>New modules plug in here and in the sidebar automatically.</p>
                  </div>
                </div>
              )}
            </div>
          </section>

          {panels.length > 0 && (
            <section>
              <div className="section-head">
                <h2>Activity</h2>
              </div>
              <div className="flex flex-col gap-4">
                {panels.map((w) => <w.component key={w.id} />)}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  )
}

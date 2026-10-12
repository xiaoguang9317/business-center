import { Layers, Lock, Plus, ShieldCheck } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { APP_NAME, APP_TAGLINE } from '@/app/config'
import { useAuth } from '@/core/auth/useAuth'
import { Brand } from '@/core/layout/Brand'
import { gradient } from '@/core/layout/useNavigation'
import { useModules } from '@/core/module'

/** Two-panel layout shared by sign-in and registration. Signed-in users are sent on. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const auth = useAuth()
  const location = useLocation()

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
        <Brand asLink={false} className="text-white!" />
        <div>
          <h2>
            {APP_TAGLINE.split(',')[0]},<br />
            <span>{APP_TAGLINE.split(',').slice(1).join(',').trim()}</span>
          </h2>
          <p className="lead">One workspace for every part of your business — each team sees exactly the apps and actions their role allows.</p>
          <div className="auth-card-wrap">
            <ModuleMosaic />
          </div>
        </div>
        <div className="facts">
          <span><Layers size={15} /> Modular apps</span>
          <span><Lock size={15} /> Role-based access</span>
          <span><ShieldCheck size={15} /> Secure by default</span>
        </div>
      </section>
      <section className="auth-form-side">{children}</section>
    </div>
  )
}

/** Decorative preview of the installed modules. */
function ModuleMosaic() {
  const modules = useModules()
  const heights = [38, 62, 45, 80, 58, 92, 70]
  return (
    <div className="mosaic">
      <div className="mosaic-tile wide" style={{ animationDelay: '0ms' }}>
        <span className="app-icon" style={{ background: gradient(['#8B7BFF', '#2DD4A8']) }}><Layers size={20} /></span>
        <div>
          <b>{APP_NAME}</b>
          <span className="block">{modules.length} apps installed</span>
        </div>
        <div className="mosaic-bars">
          {heights.map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${200 + i * 70}ms` }} />)}
        </div>
      </div>
      {modules.map((m, i) => (
        <div key={m.id} className="mosaic-tile" style={{ animationDelay: `${120 + i * 90}ms` }}>
          <span className="app-icon" style={{ background: gradient(m.color) }}><m.icon size={19} /></span>
          <b>{m.name}</b>
          <span>{m.description}</span>
        </div>
      ))}
      {modules.length % 2 === 1 && (
        <div className="mosaic-tile ghost" style={{ animationDelay: `${120 + modules.length * 90}ms` }}>
          <Plus size={18} />
          More apps soon
        </div>
      )}
    </div>
  )
}

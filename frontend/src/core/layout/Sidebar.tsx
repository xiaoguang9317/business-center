import { ChevronRight, Home, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router'
import { APP_NAME, brand } from '@/app/config'
import { BrandIcon } from '@/app/BrandIcon'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { gradient, useVisibleModules, type VisibleModule } from './useNavigation'

const MOBILE = '(max-width: 860px)' // the sidebar is a full-width drawer there (shell.css)

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

const inModule = (m: VisibleModule, path: string) => path === m.path || path.startsWith(`${m.path}/`)

/**
 * The sidebar. Expanded, each module is one row that folds its pages open or
 * shut — the module you're in opens by itself and the others fold, so the list
 * stays short; a one-page module links straight there. Collapsed (desktop), it
 * is a rail of module badges: hover or click one for a menu of its pages.
 */
export function Sidebar({ collapsed, onToggleCollapsed, onSearch, onNavigate }: {
  collapsed: boolean
  onToggleCollapsed: () => void
  onSearch: () => void
  onNavigate: () => void
}) {
  const modules = useVisibleModules()
  const b = brand.useT()
  const t = useT()
  const { pathname } = useLocation()
  const mobile = useMedia(MOBILE)
  const rail = collapsed && !mobile
  const active = modules.find((m) => inModule(m, pathname))?.id

  // the module you navigate into opens, the others fold (you can still open more by hand)
  const [open, setOpen] = useState<string[]>(() => (active ? [active] : []))
  const [seen, setSeen] = useState(active)
  if (active !== seen) {
    setSeen(active)
    setOpen(active ? [active] : [])
  }
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))

  return (
    <aside className="side" aria-label={t('shell.mainNav')} onClick={(e) => (e.target as HTMLElement).closest('a') && onNavigate()}>
      <Link to="/" className="side-head" title={APP_NAME}>
        <span className="ws-mark"><BrandIcon /></span>
        <span className="ws-name">
          <b className="metal-text">{APP_NAME}</b>
          <span>{b('product')}</span>
        </span>
      </Link>

      <button type="button" className="side-search" onClick={onSearch} title={t('shell.searchTitle')}>
        <Search size={15} />
        <span>{t('shell.search')}</span>
        <kbd>Ctrl K</kbd>
      </button>

      <nav className="side-scroll">
        <NavLink to="/" end className="side-link side-home" title={rail ? t('shell.home') : undefined}>
          <span className="side-ico"><Home size={16} strokeWidth={1.9} /></span>
          <span className="lbl-x">{t('shell.home')}</span>
        </NavLink>
        <div className="side-sep" />

        {rail ? (
          <Rail modules={modules} active={active} />
        ) : (
          modules.map((m) => {
            const isOpen = open.includes(m.id)
            const isActive = m.id === active
            const badge = <span className="mod-dot" style={{ background: gradient(m.color) }}><m.icon strokeWidth={2.2} /></span>
            if (m.nav.length === 1) {
              const only = m.nav[0]
              return (
                <div key={m.id} className={cn('side-mod', isActive && 'is-active')}>
                  <NavLink to={only.to} end={only.end} className="side-mod-head">
                    {badge}
                    <span className="side-mod-name">{m.name}</span>
                  </NavLink>
                </div>
              )
            }
            return (
              <div key={m.id} className={cn('side-mod', isActive && 'is-active', isOpen && 'is-open')}>
                <button type="button" className="side-mod-head" aria-expanded={isOpen} onClick={() => toggle(m.id)}>
                  {badge}
                  <span className="side-mod-name">{m.name}</span>
                  {isActive && !isOpen && <span className="side-here" aria-hidden="true" />}
                  <ChevronRight size={15} className="side-chev" aria-hidden="true" />
                </button>
                <div className="side-sub">
                  <div className="side-sub-inner" inert={!isOpen}>
                    {m.nav.map(({ to, label, icon: Icon, end }) => (
                      <NavLink key={to} to={to} end={end} className="side-link">
                        <span className="side-ico"><Icon size={15} strokeWidth={1.9} /></span>
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </nav>

      <div className="side-foot">
        <button type="button" className="side-collapse" onClick={onToggleCollapsed} title={collapsed ? t('shell.expand') : t('shell.collapse')}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span className="lbl-x">{t('shell.collapseShort')}</span>
        </button>
      </div>
    </aside>
  )
}

/** The collapsed rail: one badge per module, each with a fly-out menu of its pages. */
function Rail({ modules, active }: { modules: VisibleModule[]; active?: string }) {
  const { pathname } = useLocation()
  const [fly, setFly] = useState<{ id: string; top: number; left: number } | null>(null)
  const closeTimer = useRef(0)
  const flyRef = useRef<HTMLDivElement>(null)

  // navigating closes it
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setFly(null)
  }

  const show = (id: string, el: HTMLElement) => {
    window.clearTimeout(closeTimer.current)
    const r = el.getBoundingClientRect()
    setFly({ id, top: r.top, left: r.right + 8 })
  }
  const hideSoon = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setFly(null), 160)
  }
  const keep = () => window.clearTimeout(closeTimer.current)

  useEffect(() => {
    if (!fly) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFly(null)
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!flyRef.current?.contains(target) && !(target as Element).closest?.('.rail-btn')) setFly(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [fly])
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  const flyMod = fly ? modules.find((m) => m.id === fly.id) : undefined

  return (
    <div className="side-rail">
      {modules.map((m) => {
        const badge = <span className="mod-dot" style={{ background: gradient(m.color) }}><m.icon strokeWidth={2.2} /></span>
        const cls = cn('rail-btn', m.id === active && 'is-active', fly?.id === m.id && 'is-open')
        if (m.nav.length === 1) {
          return (
            <NavLink key={m.id} to={m.nav[0].to} end={m.nav[0].end} className={cls} title={m.name} aria-label={m.name}>
              {badge}
            </NavLink>
          )
        }
        return (
          <button
            key={m.id}
            type="button"
            className={cls}
            aria-label={m.name}
            aria-haspopup="menu"
            aria-expanded={fly?.id === m.id}
            onMouseEnter={(e) => show(m.id, e.currentTarget)}
            onMouseLeave={hideSoon}
            onFocus={(e) => show(m.id, e.currentTarget)}
            onClick={(e) => (fly?.id === m.id ? setFly(null) : show(m.id, e.currentTarget))}
          >
            {badge}
          </button>
        )
      })}

      {fly && flyMod &&
        createPortal(
          <div
            ref={flyRef}
            className="side-fly"
            role="menu"
            aria-label={flyMod.name}
            style={{ top: Math.min(fly.top, window.innerHeight - 60 - flyMod.nav.length * 38), left: fly.left } as CSSProperties}
            onMouseEnter={keep}
            onMouseLeave={hideSoon}
          >
            <div className="side-fly-title">
              <span className="mod-dot" style={{ background: gradient(flyMod.color) }}><flyMod.icon strokeWidth={2.2} /></span>
              {flyMod.name}
            </div>
            {flyMod.nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} role="menuitem" className="side-link">
                <span className="side-ico"><Icon size={15} strokeWidth={1.9} /></span>
                <span>{label}</span>
              </NavLink>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}

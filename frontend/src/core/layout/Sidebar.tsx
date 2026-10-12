import { Home, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { APP_NAME, BrandIcon } from '@/app/config'
import { gradient, useVisibleModules } from './useNavigation'

export function Sidebar({ collapsed, onToggleCollapsed, onSearch, onNavigate }: {
  collapsed: boolean
  onToggleCollapsed: () => void
  onSearch: () => void
  onNavigate: () => void
}) {
  const modules = useVisibleModules()

  return (
    <aside className="side" aria-label="Main navigation" onClick={(e) => (e.target as HTMLElement).closest('a') && onNavigate()}>
      <Link to="/" className="side-head" title={APP_NAME}>
        <span className="ws-mark"><BrandIcon /></span>
        <span className="ws-name">
          <b>{APP_NAME}</b>
          <span>Workspace</span>
        </span>
      </Link>

      <button type="button" className="side-search" onClick={onSearch} title="Search (Ctrl K)">
        <Search size={15} />
        <span>Search…</span>
        <kbd>Ctrl K</kbd>
      </button>

      <nav className="side-scroll">
        <NavLink to="/" end className="side-link" title={collapsed ? 'Home' : undefined}>
          <Home size={18} strokeWidth={1.8} />
          <span className="lbl-x">Home</span>
        </NavLink>

        {modules.map((m) => (
          <div key={m.id} className="side-section">
            <div className="side-section-title" title={collapsed ? m.name : undefined}>
              <span className="mod-dot" style={{ background: gradient(m.color) }}><m.icon /></span>
              <span className="lbl-x">{m.name}</span>
            </div>
            {m.nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="side-link" title={collapsed ? label : undefined}>
                <Icon size={18} strokeWidth={1.8} />
                <span className="lbl-x">{label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="side-foot">
        <button type="button" className="side-collapse" onClick={onToggleCollapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span className="lbl-x">Collapse</span>
        </button>
      </div>
    </aside>
  )
}

import { Home, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { APP_NAME, brand } from '@/app/config'
import { BrandIcon } from '@/app/BrandIcon'
import { useT } from '@/core/i18n/strings'
import { gradient, useVisibleModules } from './useNavigation'

export function Sidebar({ collapsed, onToggleCollapsed, onSearch, onNavigate }: {
  collapsed: boolean
  onToggleCollapsed: () => void
  onSearch: () => void
  onNavigate: () => void
}) {
  const modules = useVisibleModules()
  const b = brand.useT()
  const t = useT()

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
        <NavLink to="/" end className="side-link" title={collapsed ? t('shell.home') : undefined}>
          <span className="side-ico"><Home size={16} strokeWidth={1.9} /></span>
          <span className="lbl-x">{t('shell.home')}</span>
        </NavLink>

        {modules.map((m) => (
          <div key={m.id} className="side-section">
            <div className="side-section-title" title={collapsed ? m.name : undefined}>
              <span className="mod-dot" style={{ background: gradient(m.color) }}><m.icon strokeWidth={2.2} /></span>
              <span className="lbl-x">{m.name}</span>
            </div>
            {m.nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className="side-link" title={collapsed ? label : undefined}>
                <span className="side-ico"><Icon size={16} strokeWidth={1.9} /></span>
                <span className="lbl-x">{label}</span>
              </NavLink>
            ))}
          </div>
        ))}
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

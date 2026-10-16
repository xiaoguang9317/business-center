import { Menu, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { storage } from '@/core/lib/storage'
import { Button } from '@/ui/Button'
import { hasOpenOverlay } from '@/ui/overlayStack'
import { Breadcrumbs } from './Breadcrumbs'
import { CommandPalette } from './CommandPalette'
import { IdleLock } from './IdleLock'
import { Sidebar } from './Sidebar'
import { UserMenu } from './UserMenu'

const COLLAPSE_KEY = 'bc.sidebar.collapsed'
// longest page entrance (styles/page-motion.css), after which .pm-enter goes
const ENTRANCE_MS = 2200

/**
 * The routed page. Re-mounted per path, it carries .pm-enter while it enters,
 * so the entrance plays on every navigation but not when content changes later.
 */
function PageView() {
  const [entering, setEntering] = useState(true)
  useEffect(() => {
    const id = window.setTimeout(() => setEntering(false), ENTRANCE_MS)
    return () => window.clearTimeout(id)
  }, [])
  return (
    <main className={cn('page', entering && 'pm-enter')}>
      <Outlet />
    </main>
  )
}

/** Signed-in layout: sidebar, top bar (breadcrumbs, search, user menu) and the page. */
export function AppShell() {
  const location = useLocation()
  const t = useT()
  const [collapsed, setCollapsed] = useState(() => storage.get(COLLAPSE_KEY) === '1')
  const [navOpen, setNavOpen] = useState(false)
  const [palette, setPalette] = useState(false)

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      storage.set(COLLAPSE_KEY, c ? '0' : '1')
      return !c
    })

  // Ctrl/⌘ K opens the palette anywhere; "/" focuses the page's search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
        return
      }
      const el = document.activeElement as HTMLElement | null
      const typing = el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)
      if (e.key === '/' && !typing && !hasOpenOverlay()) {
        const search = document.getElementById('search')
        if (search) {
          e.preventDefault()
          search.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={cn('app', collapsed && 'collapsed', navOpen && 'nav-open')}>
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} onSearch={() => setPalette(true)} onNavigate={() => setNavOpen(false)} />
      {navOpen && <div className="overlay z-[35]!" onClick={() => setNavOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <Button variant="ghost" icon className="menu-btn hidden" aria-label={t('shell.openMenu')} onClick={() => setNavOpen(true)}>
            <Menu size={18} />
          </Button>
          <Breadcrumbs />
          <div className="top-actions">
            <button type="button" className="top-search" onClick={() => setPalette(true)}>
              <Search size={15} />
              <span>{t('shell.searchJump')}</span>
              <kbd>Ctrl K</kbd>
            </button>
            <UserMenu />
          </div>
        </header>
        <PageView key={location.pathname} />
      </div>

      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <IdleLock />
    </div>
  )
}

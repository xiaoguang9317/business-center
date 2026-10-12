import { ChevronDown, Lock, LogOut, Moon, Sun, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { lockScreen } from '@/core/auth/lock'
import { useAuth } from '@/core/auth/useAuth'
import { initials } from '@/core/lib/format'
import { useTheme } from '@/core/theme/useTheme'

export function UserMenu() {
  const auth = useAuth()
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (auth.status !== 'authenticated') return null
  const u = auth.user
  const roles = u.roles.map((r) => r.name).join(', ') || 'no role'

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="user-trigger" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="avatar">{initials(u.username)}</span>
        <span className="meta">
          <b>{u.name || u.username}</b>
          <span>{roles}</span>
        </span>
        <ChevronDown size={15} className="text-muted" />
      </button>
      {open && (
        <div className="menu" role="menu" onClick={(e) => (e.target as HTMLElement).closest('a, button') && setOpen(false)}>
          <div className="menu-head">
            <span className="avatar">{initials(u.username)}</span>
            <div className="min-w-0">
              <b>{u.username}</b>
              <span>{roles}</span>
            </div>
          </div>
          <Link to="/account" className="menu-item" role="menuitem"><UserRound size={16} /> Account settings</Link>
          <button type="button" className="menu-item" role="menuitem" onClick={toggle}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <button type="button" className="menu-item" role="menuitem" onClick={lockScreen}><Lock size={16} /> Lock screen</button>
          <div className="menu-sep" />
          <button type="button" className="menu-item danger" role="menuitem" onClick={() => auth.logout()}><LogOut size={16} /> Sign out</button>
        </div>
      )}
    </div>
  )
}

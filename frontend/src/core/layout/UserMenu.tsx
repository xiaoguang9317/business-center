import { ChevronDown, Lock, LogOut, Moon, Sun, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { lockScreen } from '@/core/auth/lock'
import { useAuth } from '@/core/auth/useAuth'
import { LanguageSwitch } from '@/core/i18n/LanguageSwitch'
import { roleLabel, useT } from '@/core/i18n/strings'
import { useTheme } from '@/core/theme/useTheme'
import { Face } from '@/ui/Face'

export function UserMenu() {
  const auth = useAuth()
  const { theme, toggle } = useTheme()
  const t = useT()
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
  const roles = u.roles.map((r) => roleLabel(r.name)).join(t.locale === 'zh' ? '、' : ', ') || t('menu.noRole')

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="user-trigger" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="avatar"><Face name={u.username} photoId={u.avatar_id} /></span>
        <span className="meta">
          <b>{u.name || u.username}</b>
          <span>{roles}</span>
        </span>
        <ChevronDown size={15} className="text-muted" />
      </button>
      {open && (
        <div className="menu" role="menu" onClick={(e) => (e.target as HTMLElement).closest('a, button') && setOpen(false)}>
          <div className="menu-head">
            <span className="avatar"><Face name={u.username} photoId={u.avatar_id} /></span>
            <div className="min-w-0">
              <b>{u.username}</b>
              <span>{roles}</span>
            </div>
          </div>
          <Link to="/account" className="menu-item" role="menuitem"><UserRound size={16} /> {t('menu.account')}</Link>
          <button type="button" className="menu-item" role="menuitem" onClick={toggle}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? t('menu.light') : t('menu.dark')}
          </button>
          <div className="menu-lang"><LanguageSwitch /></div>
          <button type="button" className="menu-item" role="menuitem" onClick={lockScreen}><Lock size={16} /> {t('menu.lock')}</button>
          <div className="menu-sep" />
          <button type="button" className="menu-item danger" role="menuitem" onClick={() => auth.logout()}><LogOut size={16} /> {t('menu.signOut')}</button>
        </div>
      )}
    </div>
  )
}

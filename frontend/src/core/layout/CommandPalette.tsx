import { CornerDownLeft, Home, Languages, Lock, LogOut, Moon, Search, Sun, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { lockScreen } from '@/core/auth/lock'
import { useAuth } from '@/core/auth/useAuth'
import { setLocale } from '@/core/i18n/locale'
import { useT } from '@/core/i18n/strings'
import { useTheme } from '@/core/theme/useTheme'
import { overlayStack } from '@/ui/overlayStack'
import { useNavigation } from './useNavigation'

type Item = { id: string; group: string; label: string; icon: LucideIcon; hint?: string; terms: string; run: () => void }

/** Ctrl/⌘ K: jump to any page or run an action the user is allowed to. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const modules = useNavigation()
  const navigate = useNavigate()
  const { theme, toggle } = useTheme()
  const { logout } = useAuth()
  const t = useT()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()

  const items = useMemo<Item[]>(() => {
    const go = (to: string) => () => navigate(to)
    const pages = t('cmd.pages')
    const actions = t('cmd.actions')
    const prefs = t('cmd.preferences')
    const out: Item[] = [{ id: 'home', group: pages, label: t('shell.home'), icon: Home, terms: 'home dashboard overview 首页 工作台 概览', run: go('/') }]
    for (const m of modules) {
      for (const n of m.nav) {
        out.push({ id: `nav:${n.to}`, group: pages, label: n.label, icon: n.icon, hint: m.name, terms: `${n.label} ${m.name}`, run: go(n.to) })
      }
    }
    for (const m of modules) {
      for (const c of m.commands) {
        out.push({ id: `cmd:${m.id}:${c.id}`, group: actions, label: c.label, icon: c.icon, hint: m.name, terms: `${c.label} ${m.name} ${c.keywords ?? ''}`, run: go(c.to) })
      }
    }
    out.push(
      { id: 'theme', group: prefs, label: theme === 'dark' ? t('cmd.toLight') : t('cmd.toDark'), icon: theme === 'dark' ? Sun : Moon, terms: 'theme dark light appearance mode 主题 深色 浅色 外观 模式', run: toggle },
      t.locale === 'zh'
        ? { id: 'lang', group: prefs, label: 'Switch to English', icon: Languages, terms: 'switch to english language 语言 english 中文 chinese 切换 英文', run: () => setLocale('en') }
        : { id: 'lang', group: prefs, label: '切换到中文', icon: Languages, terms: 'switch to chinese language 语言 english 中文 chinese 切换', run: () => setLocale('zh') },
      { id: 'lock', group: prefs, label: t('menu.lock'), icon: Lock, terms: 'lock screen away idle 锁屏 锁定 离开', run: lockScreen },
      { id: 'logout', group: prefs, label: t('menu.signOut'), icon: LogOut, terms: 'logout sign out exit 退出登录 登出', run: () => logout() },
    )
    // the visible label is always searchable too
    return out.map((it) => ({ ...it, terms: `${it.label} ${it.terms}` }))
  }, [modules, navigate, theme, toggle, logout, t])

  // every query word must appear somewhere in the item's terms
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return words.length ? items.filter((it) => words.every((w) => it.terms.toLowerCase().includes(w))) : items
  }, [items, query])

  useEffect(() => {
    overlayStack.push(id)
    return () => {
      overlayStack.splice(overlayStack.indexOf(id), 1)
    }
  }, [id])

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const run = (it: Item | undefined) => {
    if (!it) return
    onClose()
    it.run()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, shown.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(shown[active])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  let lastGroup = ''
  return createPortal(
    <>
      <div className="overlay z-[69]!" onClick={onClose} />
      <div className="cmdk-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="cmdk" role="dialog" aria-modal="true" aria-label={t('cmd.label')} onKeyDown={onKeyDown}>
          <div className="cmdk-input">
            <Search size={18} />
            <input
              autoFocus
              placeholder={t('cmd.placeholder')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
            />
          </div>
          <div className="cmdk-list" id={`${id}-list`} role="listbox" ref={listRef}>
            {shown.length === 0 && <div className="cmdk-empty">{t('cmd.empty', { query })}</div>}
            {shown.map((it, i) => {
              const header = it.group !== lastGroup ? <div className="cmdk-group">{it.group}</div> : null
              lastGroup = it.group
              return (
                <div key={it.id}>
                  {header}
                  <div
                    className="cmdk-item"
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(it)}
                  >
                    <span className="ico"><it.icon size={16} /></span>
                    {it.label}
                    {i === active ? <CornerDownLeft size={14} className="hint" /> : it.hint && <span className="hint">{it.hint}</span>}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="cmdk-foot">
            <span><kbd>↑</kbd><kbd>↓</kbd>{t('cmd.navigate')}</span>
            <span><kbd>Enter</kbd>{t('cmd.open')}</span>
            <span><kbd>Esc</kbd>{t('cmd.close')}</span>
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}

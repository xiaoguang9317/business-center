import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { storage } from '@/core/lib/storage'
import { SmartCursor } from '@/core/theme/SmartCursor'
import { ThemeContext, type Theme as Resolved, type ThemePref as Pref } from '@/core/theme/useTheme'

const KEY = 'bc.theme' // keep in sync with public/theme-init.js
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function resolve(pref: Pref): Resolved {
  return pref === 'system' ? (media().matches ? 'dark' : 'light') : pref
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<Pref>(() => (storage.get(KEY) as Pref) || 'system')
  const [theme, setTheme] = useState<Resolved>(() => resolve(pref))

  useEffect(() => {
    const apply = () => {
      const t = resolve(pref)
      setTheme(t)
      document.documentElement.dataset.theme = t
    }
    apply()
    if (pref !== 'system') return
    const m = media()
    m.addEventListener('change', apply)
    return () => m.removeEventListener('change', apply)
  }, [pref])

  const setPref = useCallback((p: Pref) => {
    storage.set(KEY, p)
    setPrefState(p)
  }, [])
  const toggle = useCallback(() => setPref(theme === 'dark' ? 'light' : 'dark'), [theme, setPref])

  return (
    <ThemeContext.Provider value={{ theme, pref, setPref, toggle }}>
      <SmartCursor />
      {children}
    </ThemeContext.Provider>
  )
}

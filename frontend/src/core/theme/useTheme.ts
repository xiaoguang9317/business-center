import { createContext, useContext } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
export type Theme = 'light' | 'dark'

export const ThemeContext = createContext<{
  theme: Theme
  pref: ThemePref
  setPref: (p: ThemePref) => void
  toggle: () => void
} | null>(null)

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}

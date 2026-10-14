import { useMemo } from 'react'
import type { PermissionKey } from '@/core/auth/permissions'
import { useAuth } from '@/core/auth/useAuth'
import { useLocale } from '@/core/i18n/locale'
import { text } from '@/core/i18n/messages'
import { useModules, type AppModule, type Command, type NavItem } from '@/core/module'

type Resolved<T, K extends keyof T> = Omit<T, K> & { [P in K]: string }

/** A module with texts in the current language and nav, widgets and commands filtered to what the user may use. */
export type VisibleModule = Resolved<Omit<AppModule, 'nav' | 'commands'>, 'name' | 'description'> &
  Required<Pick<AppModule, 'widgets'>> & {
    nav: Resolved<NavItem, 'label'>[]
    commands: Resolved<Command, 'label'>[]
  }

/** Installed modules, translated and permission-filtered for the signed-in user. */
export function useNavigation(): VisibleModule[] {
  const modules = useModules()
  const { can } = useAuth()
  const locale = useLocale()
  return useMemo(() => {
    void locale // texts are resolved for this language
    const ok = (perms?: PermissionKey[]) => !perms || can(...perms)
    return modules.map((m) => ({
      ...m,
      name: text(m.name),
      description: text(m.description),
      nav: (m.nav ?? []).filter((i) => ok(i.perms)).map((i) => ({ ...i, label: text(i.label) })),
      widgets: (m.widgets ?? []).filter((w) => ok(w.perms)),
      commands: (m.commands ?? []).filter((c) => ok(c.perms)).map((c) => ({ ...c, label: text(c.label) })),
    }))
  }, [modules, can, locale])
}

/** Modules shown in the sidebar and launcher (the user can open at least one page). */
export function useVisibleModules() {
  const all = useNavigation()
  return useMemo(() => all.filter((m) => m.nav.length > 0), [all])
}

export const gradient = ([a, b]: [string, string]) => `linear-gradient(135deg, ${a}, ${b})`

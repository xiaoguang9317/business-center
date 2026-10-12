import { useMemo } from 'react'
import type { PermissionKey } from '@/core/auth/permissions'
import { useAuth } from '@/core/auth/useAuth'
import { useModules, type AppModule } from '@/core/module'

/** A module with nav, widgets and commands already filtered to what the user may use. */
export type VisibleModule = AppModule & Required<Pick<AppModule, 'nav' | 'widgets' | 'commands'>>

/** Installed modules, permission-filtered for the signed-in user. */
export function useNavigation(): VisibleModule[] {
  const modules = useModules()
  const { can } = useAuth()
  return useMemo(() => {
    const ok = (perms?: PermissionKey[]) => !perms || can(...perms)
    return modules.map((m) => ({
      ...m,
      nav: (m.nav ?? []).filter((i) => ok(i.perms)),
      widgets: (m.widgets ?? []).filter((w) => ok(w.perms)),
      commands: (m.commands ?? []).filter((c) => ok(c.perms)),
    }))
  }, [modules, can])
}

/** Modules shown in the sidebar and launcher (the user can open at least one page). */
export function useVisibleModules() {
  const all = useNavigation()
  return useMemo(() => all.filter((m) => m.nav.length > 0), [all])
}

export const gradient = ([a, b]: [string, string]) => `linear-gradient(135deg, ${a}, ${b})`

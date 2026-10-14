import type { LucideIcon } from 'lucide-react'
import { createContext, useContext, type ComponentType } from 'react'
import type { RouteObject } from 'react-router'
import type { PermissionKey } from '@/core/auth/permissions'
import type { Text } from '@/core/i18n/messages'

/**
 * The contract every business module implements. The shell, router, home
 * page and command palette are all assembled from the list of modules in
 * src/app/modules.ts — adding a module never means editing those.
 */
export type AppModule = {
  /** stable id, e.g. "licensing" */
  id: string
  name: Text
  /** one line shown on the home page app launcher */
  description: Text
  icon: LucideIcon
  /** two-stop gradient for the module's tile and icon */
  color: [string, string]
  /** where the launcher tile goes */
  path: string
  /** the module is visible if the user holds any of these (omit = everyone) */
  perms?: PermissionKey[]
  /** sidebar entries, shown under the module's name */
  nav?: NavItem[]
  /** pages inside the app shell (paths without a leading slash) */
  routes?: RouteObject[]
  /** full-screen pages outside the shell (e.g. sign-in) */
  publicRoutes?: RouteObject[]
  /** cards for the home dashboard */
  widgets?: HomeWidget[]
  /** command palette actions (pages are added automatically from nav) */
  commands?: Command[]
}

export type NavItem = {
  to: string
  label: Text
  icon: LucideIcon
  /** match only this exact path */
  end?: boolean
  perms?: PermissionKey[]
}

export type HomeWidget = {
  id: string
  /** "stat" widgets render in the KPI strip, "panel" widgets in the grid */
  kind: 'stat' | 'panel'
  component: ComponentType
  perms?: PermissionKey[]
}

export type Command = {
  id: string
  label: Text
  icon: LucideIcon
  to: string
  /** extra words to match in the palette */
  keywords?: string
  perms?: PermissionKey[]
  /** also show as a quick action on the home page */
  quick?: boolean
}

/** Breadcrumb label for a route: `handle: crumb(() => t('nav.licenses'))`. */
export const crumb = (label: Text) => ({ crumb: label })

// ---- installed modules, provided once by the app ----

export const ModulesContext = createContext<AppModule[]>([])

/** The installed modules (see src/app/modules.ts). */
export const useModules = () => useContext(ModulesContext)

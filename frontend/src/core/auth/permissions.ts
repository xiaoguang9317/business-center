// Permission keys are plain strings declared by each module
// (see modules/*/permissions.ts). The server enforces them; the UI uses them
// to hide pages and actions.
export type PermissionKey = string

/** App-level permissions (not owned by a module). */
export const CORE = {
  DashboardView: 'dashboard.view',
} as const

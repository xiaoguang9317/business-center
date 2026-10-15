import type { AppModule } from '@/core/module'
import { callsModule } from '@/modules/calls/module'
import { identityModule } from '@/modules/identity/module'
import { jobsModule } from '@/modules/jobs/module'
import { licensingModule } from '@/modules/licensing/module'
import { timeModule } from '@/modules/time/module'

/**
 * Installed modules, in sidebar order. To add a module, create
 * src/modules/<name>/module.tsx exporting an AppModule and list it here —
 * routes, sidebar, home widgets and command palette pick it up automatically.
 */
export const MODULES: AppModule[] = [callsModule, jobsModule, timeModule, licensingModule, identityModule]

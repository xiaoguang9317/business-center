import { t } from '@/modules/jobs/i18n'
import type { Stage } from '@/modules/jobs/types'

export const STAGES: Stage[] = ['applied', 'interview', 'rejected', 'offer']

export const stageLabel = (s: Stage) => t(`stage.${s}`)

export const isStage = (s: string | null): s is Stage => !!s && (STAGES as string[]).includes(s)

/** "(interview + rejected + offer) / applied" as a whole percent, or null when nothing was applied. */
export function responseRate(x: { applied: number; interview: number; rejected: number; offer: number }) {
  return x.applied > 0 ? Math.round(((x.interview + x.rejected + x.offer) / x.applied) * 100) : null
}

/** "Company · Title", with whichever is present. */
export const appWhat = (a: { company: string; title: string }) => [a.company, a.title].filter(Boolean).join(' · ')

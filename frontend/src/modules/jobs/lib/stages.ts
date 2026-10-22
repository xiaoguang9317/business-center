import { t } from '@/modules/jobs/i18n'
import type { Industry, RejectedStep, SourceKind, Stage, StageCounts } from '@/modules/jobs/types'

/** In pipeline order; "rejected" can happen at any point and comes last. */
export const STAGES: Stage[] = ['applied', 'interview', 'tech', 'final', 'offer', 'rejected']

/** The forward pipeline (without "rejected"). */
export const PIPELINE = ['applied', 'interview', 'tech', 'final', 'offer'] as const satisfies readonly Stage[]

export const stageLabel = (s: Stage) => t(`stage.${s}`)

export const isStage = (s: string | null): s is Stage => !!s && (STAGES as string[]).includes(s)

export const sumStages = (c: StageCounts) => STAGES.reduce((a, s) => a + (c[s] ?? 0), 0)

/** Applications whose stage is `from` or later in the pipeline (interview < tech < final < offer). */
export function reached(c: StageCounts, from: (typeof PIPELINE)[number]) {
  if (from === 'applied') return sumStages(c)
  return PIPELINE.slice(PIPELINE.indexOf(from)).reduce((a, s) => a + (c[s] ?? 0), 0)
}

/** Interviews of any kind: interview + tech + final. */
export const interviews = (c: StageCounts) => (c.interview ?? 0) + (c.tech ?? 0) + (c.final ?? 0)

/** Share of applications that moved past "applied", as a whole percent; null when there are none. */
export function responseRate(c: StageCounts, total = sumStages(c)) {
  return total > 0 ? Math.round(((total - (c.applied ?? 0)) / total) * 100) : null
}

/** "Company · Title", with whichever is present. */
export const appWhat = (a: { company: string; title: string }) => [a.company, a.title].filter(Boolean).join(' · ')

/** "LinkedIn" or "Other · .io" as plain text (charts, selects). */
export function sourceText(s: { name: string; kind: SourceKind; tld?: string }) {
  if (s.kind === 'other') return s.tld ? t('source.otherTld', { tld: s.tld }) : t('source.other')
  if (s.kind === 'manual' && (!s.name || s.name === 'Manual')) return t('source.manual')
  return s.name
}

/** Rejection steps, in pipeline order. */
export const STEPS: RejectedStep[] = ['application', 'intro', 'tech', 'final']

export const stepLabel = (s: RejectedStep) => t(`step.${s}`)

export const isStep = (s: string | null | undefined): s is RejectedStep => !!s && (STEPS as string[]).includes(s)

/** The rejection step that matches the stage an application was at (mirrors the server). */
export function stepAt(s: Stage): RejectedStep {
  if (s === 'interview') return 'intro'
  if (s === 'tech') return 'tech'
  if (s === 'final' || s === 'offer') return 'final'
  return 'application'
}

/** The choices for "Matched industry": matched (recent company / other company) or not matched. */
export const MATCHED = ['matched_recent', 'matched_other'] as const satisfies readonly Industry[]
export const INDUSTRIES: Industry[] = [...MATCHED, 'not_matched']

export const industryLabel = (i: Industry) => t(`industry.${i}`)

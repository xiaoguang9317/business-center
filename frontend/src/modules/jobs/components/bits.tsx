import { Building2, ChevronDown, Globe, Mail, MapPin, Megaphone, PenLine, type LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { fmtDateTime } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { useT } from '@/modules/jobs/i18n'
import { appliedZoneLabel } from '@/modules/jobs/lib/applied'
import { isRegion, regionLabel } from '@/modules/jobs/lib/regions'
import { STAGES, industryLabel, stageLabel, stepLabel } from '@/modules/jobs/lib/stages'
import type { Application, SourceKind, Stage } from '@/modules/jobs/types'
import { imageUrl } from '@/core/lib/images'

export function StagePill({ stage }: { stage: Stage }) {
  return <span className={cn('pill', `stage-${stage}`)}>{stageLabel(stage)}</span>
}

/** The stage as a compact pill-styled select: picking a value saves it right away. */
export function StageSelect({ stage, label, onChange, disabled }: { stage: Stage; label: string; onChange: (s: Stage) => void; disabled?: boolean }) {
  return (
    <span className={cn('jstage pill', `stage-${stage}`)}>
      <select aria-label={label} value={stage} disabled={disabled} onChange={(e) => onChange(e.target.value as Stage)} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {STAGES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}
      </select>
      <ChevronDown aria-hidden="true" />
    </span>
  )
}

/** Under the stage: where a rejection happened, or the resume's ATS score and matched industry. */
export function StageMeta({ application: a }: { application: Application }) {
  const t = useT()
  if (a.stage === 'rejected') {
    if (a.auto_rejected) return <div className="jstage-meta is-rej" title={t('auto.title')}>{t('auto.short')}</div>
    return a.rejected_step ? <div className="jstage-meta is-rej">{t('hist.at', { step: stepLabel(a.rejected_step) })}</div> : null
  }
  const parts = [a.ats_score !== null ? t('ats.short', { n: a.ats_score }) : '', a.industry ? industryLabel(a.industry) : ''].filter(Boolean)
  return parts.length ? <div className="jstage-meta">{parts.join(' · ')}</div> : null
}

const KIND_ICON: Record<SourceKind, LucideIcon> = { board: Megaphone, ats: Building2, other: Globe, manual: PenLine, mail: Mail }

/** "LinkedIn", "Greenhouse", "Other .io", "Manual" — styled by kind, with an icon so it never relies on color. */
export function SourceBadge({ source, kind, tld }: { source: string; kind: SourceKind; tld?: string }) {
  const t = useT()
  const Icon = KIND_ICON[kind] ?? Globe
  const name = kind === 'other' ? t('source.other') : kind === 'manual' && (!source || source === 'Manual') ? t('source.manual') : source
  if (!name) return <span className="muted">—</span>
  return (
    <span className={cn('jsrc', `k-${kind}`)} title={t(`kind.${kind}`)}>
      <Icon aria-hidden="true" />
      <span className="nm">{name}</span>
      {kind === 'other' && tld && <span className="tld">{tld}</span>}
    </span>
  )
}

/** Colored dot + profile name; the name always accompanies the color. */
export function ProfileName({ name, color, photoId, className }: { name: string; color: number | null | undefined; photoId?: string | null; className?: string }) {
  if (!name) return <span className="muted">—</span>
  return (
    <span className={cn('jobs-person', className)}>
      {photoId ? (
        <img className="jphoto" src={imageUrl(photoId)} alt="" loading="lazy" style={{ '--c': personColor(color) } as CSSProperties} />
      ) : (
        <span className="pdot" style={{ '--c': personColor(color) } as CSSProperties} />
      )}
      <span className="truncate">{name}</span>
    </span>
  )
}

/** The profile's region as a compact badge; "" shows a muted "No region". */
export function RegionBadge({ region, className }: { region: string; className?: string }) {
  const t = useT()
  const set = isRegion(region)
  return (
    <span className={cn('jregion', !set && 'none', className)} title={t('region.title')}>
      <MapPin aria-hidden="true" />
      {regionLabel(region)}
    </span>
  )
}

/** "2026-10-15 14:32:05" in the zone it was applied in, with the zone underneath. */
export function AppliedTime({ application: a, inline }: { application: Pick<Application, 'applied_at' | 'applied_tz' | 'applied_offset' | 'occurred_at'>; inline?: boolean }) {
  const t = useT()
  const zone = appliedZoneLabel(a)
  return (
    <time className={cn('japplied', inline && 'compact')} dateTime={a.occurred_at} title={t('apps.localTime', { time: fmtDateTime(a.occurred_at) })}>
      <span className="at">{a.applied_at || fmtDateTime(a.occurred_at)}</span>
      {zone && <span className="tz">{zone}</span>}
    </time>
  )
}

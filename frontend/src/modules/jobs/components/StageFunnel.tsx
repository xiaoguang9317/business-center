import { Filter } from 'lucide-react'
import type { CSSProperties } from 'react'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { EmptyState } from '@/ui/display'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { useT } from '@/modules/jobs/i18n'
import { PIPELINE, STEPS, reached, stepLabel } from '@/modules/jobs/lib/stages'
import type { RejectedStep, StageCounts } from '@/modules/jobs/types'

const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v)

/**
 * The pipeline as horizontal bars: everything applied → reached interview or later → technical
 * or later → final round or later → offer. One hue, darker the further the stage (ordinal ramp);
 * rejections are shown on their own below. Every bar carries its label, count and share.
 */
export function StageFunnel({ stages, total, dim, rejectedBy }: {
  stages: StageCounts
  total: number
  dim?: boolean
  /** rejected applications per step ('' = not recorded) */
  rejectedBy?: Partial<Record<RejectedStep | '' | 'no_response', number>>
}) {
  const t = useT()
  if (total === 0) return <EmptyState icon={Filter} title={t('funnel.empty')} className="py-12!" />

  const steps = PIPELINE.map((s, i) => {
    const v = i === 0 ? total : reached(stages, s)
    return { s, v, label: t(`funnel.${s}`) }
  })
  const rejected = stages.rejected ?? 0

  return (
    <div className={cn('jbars jfunnel', dim && 'is-dim')}>
      <ol>
        {steps.map((x, i) => {
          const prev = i > 0 ? steps[i - 1].v : 0
          const tip = i > 0 && prev > 0 ? t('funnel.fromPrev', { rate: pct(x.v / prev) }) : undefined
          return (
            <li key={x.s} title={tip}>
              <span className="lbl">{x.label}</span>
              <span className="track"><span className={cn('bar', `f-${x.s}`)} style={{ '--w': `${(x.v / total) * 100}%` } as CSSProperties} /></span>
              <span className="val"><b><AnimatedNumber value={x.v} /></b><span className="pct">{pct(x.v / total)}</span></span>
            </li>
          )
        })}
      </ol>
      <div className="jfunnel-rej">
        <span className="lbl">{t('funnel.rejected')}</span>
        <span className="track"><span className="bar f-rejected" style={{ '--w': `${(rejected / total) * 100}%` } as CSSProperties} /></span>
        <span className="val"><b><AnimatedNumber value={rejected} /></b><span className="pct">{pct(rejected / total)}</span></span>
      </div>
      {rejected > 0 && rejectedBy && (
        <ol className="jfunnel-steps" aria-label={t('funnel.rejectedBy')}>
          {[...STEPS, 'no_response', ''].map((s) => {
            const v = rejectedBy[s as RejectedStep | '' | 'no_response'] ?? 0
            if (!v && (s === '' || s === 'no_response')) return null
            return (
              <li key={s || 'unknown'}>
                <span className="lbl">{s === 'no_response' ? t('auto.bucket') : s ? stepLabel(s as RejectedStep) : t('funnel.stepUnknown')}</span>
                <span className="track"><span className="bar f-rejected" style={{ '--w': `${(v / rejected) * 100}%` } as CSSProperties} /></span>
                <span className="val"><b><AnimatedNumber value={v} /></b><span className="pct">{pct(v / rejected)}</span></span>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

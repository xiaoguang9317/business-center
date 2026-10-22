import { Target } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { EmptyState } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { useT } from '@/modules/jobs/i18n'
import type { MatchGroup } from '@/modules/jobs/types'

export type MatchMeasure = 'avg' | 'sum'

/** The groups, in order; industry names chosen before Matched / Not matched are pooled as "earlier". */
const GROUPS = ['matched_recent', 'matched_other', 'not_matched', 'earlier', 'unset'] as const
type Group = (typeof GROUPS)[number]
const groupOf = (m: string): Group =>
  m === 'matched_recent' || m === 'matched_other' || m === 'not_matched' ? m : m === '' ? 'unset' : 'earlier'
const color = (g: Group) => ({ '--c': `var(--rm-${g})` }) as CSSProperties

const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v)
const score = (v: number) => nf.format(Math.round(v))

/**
 * Resume match: applications with an ATS score or an industry match (both are
 * recorded when one reaches an interview), grouped by the match answer. The
 * Average / Sum toggle (in the card header) shows each group's average ATS
 * score on a fixed 0–100 scale, or how many applications it has. A summary
 * row gives the scored count, the overall average and the matched share;
 * hovering a row gives all of its numbers.
 */
export function ResumeMatch({ matches, measure, dim }: { matches: MatchGroup[]; measure: MatchMeasure; dim?: boolean }) {
  const t = useT()
  const [hover, setHover] = useState<Group | null>(null)

  const by = new Map<Group, { count: number; scored: number; sum: number }>()
  for (const m of matches) {
    const g = groupOf(m.match)
    const cur = by.get(g) ?? { count: 0, scored: 0, sum: 0 }
    by.set(g, { count: cur.count + m.count, scored: cur.scored + m.scored, sum: cur.sum + m.score_sum })
  }
  const rows = GROUPS.filter((g) => (by.get(g)?.count ?? 0) > 0).map((g) => ({ g, ...by.get(g)! }))
  if (!rows.length) return <EmptyState icon={Target} title={t('rm.empty')} className="py-12!">{t('rm.emptyBody')}</EmptyState>

  const total = rows.reduce((a, r) => a + r.count, 0)
  const scored = rows.reduce((a, r) => a + r.scored, 0)
  const scoreSum = rows.reduce((a, r) => a + r.sum, 0)
  const matched = (by.get('matched_recent')?.count ?? 0) + (by.get('matched_other')?.count ?? 0)
  const answered = matched + (by.get('not_matched')?.count ?? 0)
  const maxCount = Math.max(...rows.map((r) => r.count))

  return (
    <div className={cn('jrm', dim && 'is-dim')}>
      <div className="jhour-sum">
        <div><span>{t('rm.scored')}</span><b><AnimatedNumber value={scored} /></b></div>
        <div><span>{t('rm.avgScore')}</span><b>{scored ? <AnimatedNumber value={scoreSum / scored} format={score} /> : '—'}</b></div>
        <div><span>{t('rm.matchedShare')}</span><b>{answered ? <AnimatedNumber value={matched / answered} format={pct} /> : '—'}</b></div>
        <div><span>{t('rm.total')}</span><b><AnimatedNumber value={total} /></b></div>
      </div>

      <div className="jbars jrm-bars" onMouseLeave={() => setHover(null)}>
        <ol>
          {rows.map((r) => {
            const avg = r.scored ? r.sum / r.scored : null
            const w = measure === 'avg' ? (avg ?? 0) / 100 : r.count / maxCount
            return (
              <li
                key={r.g}
                className="relative"
                style={color(r.g)}
                tabIndex={0}
                onMouseEnter={() => setHover(r.g)}
                onFocus={() => setHover(r.g)}
                onBlur={() => setHover(null)}
                aria-label={t('rm.aria', { name: t(`rm.g.${r.g}`), n: nf.format(r.count), avg: avg === null ? '—' : score(avg) })}
              >
                <span className="lbl"><span className="key" aria-hidden="true" />{t(`rm.g.${r.g}`)}</span>
                <span className="track"><span className="bar" style={{ '--w': `${w * 100}%` } as CSSProperties} /></span>
                <span className="val">
                  {measure === 'avg' ? (
                    <><b>{avg === null ? '—' : <AnimatedNumber value={avg} format={score} />}</b><span className="pct">/100</span></>
                  ) : (
                    <><b><AnimatedNumber value={r.count} /></b><span className="pct">{pct(r.count / total)}</span></>
                  )}
                </span>
                {hover === r.g && (
                  <div className="jtip jrm-tip" role="status">
                    <div className="d">{t(`rm.g.${r.g}`)}</div>
                    <div className="row wide"><span className="key" aria-hidden="true" /><b>{nf.format(r.count)}</b><span className="nm">{t('rm.tipApps')}</span><span className="avg">{pct(r.count / total)}</span></div>
                    <div className="row wide"><span /><b>{nf.format(r.scored)}</b><span className="nm">{t('rm.tipScored')}</span><span /></div>
                    <div className="row wide"><span /><b>{avg === null ? '—' : score(avg)}</b><span className="nm">{t('rm.tipAvg')}</span><span className="avg">{t('rm.tipSum', { n: nf.format(r.sum) })}</span></div>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
        {measure === 'avg' && <p className="jbars-more">{t('rm.scaleNote')}</p>}
      </div>
    </div>
  )
}

/** The Average / Sum toggle for the card header. */
export function MatchMeasureToggle({ value, onChange }: { value: MatchMeasure; onChange: (v: MatchMeasure) => void }) {
  const t = useT()
  return <Segmented label={t('rm.measure')} value={value} onChange={onChange} options={[{ value: 'avg', label: t('hourly.avg') }, { value: 'sum', label: t('hourly.sum') }]} />
}

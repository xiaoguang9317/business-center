import { Globe } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { EmptyState } from '@/ui/display'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { useT } from '@/modules/jobs/i18n'
import { sourceText } from '@/modules/jobs/lib/stages'
import type { SourceCount } from '@/modules/jobs/types'

const TOP = 8
const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v)

/** Applications by source (job board, ATS or "Other · .io"), top 8 as one-color horizontal bars; each row opens the filtered list. */
export function SourceBars({ sources, total, dim }: { sources: SourceCount[]; total: number; dim?: boolean }) {
  const t = useT()
  const top = sources.filter((s) => s.count > 0).slice(0, TOP)
  if (!top.length || total === 0) return <EmptyState icon={Globe} title={t('sources.empty')} className="py-12!">{t('sources.emptyBody')}</EmptyState>

  const max = top[0].count
  const rest = sources.slice(TOP).reduce((a, s) => a + s.count, 0)
  const href = (s: SourceCount) => {
    const p = new URLSearchParams({ source: s.name })
    if (s.kind === 'other' && s.tld) p.set('q', s.tld)
    return `/jobs/applications?${p}`
  }

  return (
    <div className={cn('jbars jsources', dim && 'is-dim')}>
      <ol>
        {top.map((s) => {
          const name = sourceText(s)
          return (
            <li key={`${s.name}|${s.tld}`}>
              <Link to={href(s)} className="row" title={t('sources.open', { name })}>
                <span className={cn('lbl', `k-${s.kind}`)}><span className="kind">{t(`kindShort.${s.kind}`)}</span><span className="truncate">{name}</span></span>
                <span className="track"><span className="bar" style={{ '--w': `${(s.count / max) * 100}%` } as CSSProperties} /></span>
                <span className="val"><b><AnimatedNumber value={s.count} /></b><span className="pct">{pct(s.count / total)}</span></span>
              </Link>
            </li>
          )
        })}
      </ol>
      {rest > 0 && <p className="jbars-more">{t('sources.more', { count: sources.length - TOP, n: nf.format(rest) })}</p>}
    </div>
  )
}

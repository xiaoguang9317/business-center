import { ChevronDown, ChevronUp, Globe } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/display'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { useT } from '@/modules/jobs/i18n'
import { sourceText } from '@/modules/jobs/lib/stages'
import type { SourceCount } from '@/modules/jobs/types'

const TOP = 8
const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v)
const PARTS = ['interviewed', 'rejected', 'waiting'] as const
type Part = (typeof PARTS)[number]
const partColor = (k: Part) => ({ '--c': `var(--pr-${k})` }) as CSSProperties

/**
 * Where each platform's applications stand: one 100% bar per source —
 * interviewed, rejected, still waiting — with the applied count and the
 * interview and rejection rates. Hovering a row gives the counts; each row
 * opens the filtered list.
 */
export function PlatformResults({ sources, dim }: { sources: SourceCount[]; dim?: boolean }) {
  const t = useT()
  const [hover, setHover] = useState<number | null>(null)
  const [all, setAll] = useState(false) // every source, or the top 8
  const listed = sources.filter((s) => s.count > 0)
  const top = all ? listed : listed.slice(0, TOP)
  if (!top.length) return <EmptyState icon={Globe} title={t('sources.empty')} className="py-12!">{t('sources.emptyBody')}</EmptyState>

  const parts = (s: SourceCount): Record<Part, number> => ({ interviewed: s.interviewed, rejected: s.rejected, waiting: Math.max(s.count - s.interviewed - s.rejected, 0) })
  const href = (s: SourceCount) => {
    const p = new URLSearchParams({ source: s.name })
    if (s.kind === 'other' && s.tld) p.set('q', s.tld)
    return `/jobs/applications?${p}`
  }
  const rest = listed.length - TOP

  return (
    <div className={cn('jbars jsources jplat', dim && 'is-dim')} onMouseLeave={() => setHover(null)}>
      <ul className="jplat-legend" aria-label={t('plat.legend')}>
        {PARTS.map((k) => <li key={k} style={partColor(k)}><span className="key" aria-hidden="true" />{t(`plat.${k}`)}</li>)}
      </ul>
      <div className="jplat-head" aria-hidden="true">
        <span />
        <span />
        <span>{t('plat.applied')}</span>
        <span>{t('plat.interviewRate')}</span>
        <span>{t('plat.rejectRate')}</span>
      </div>
      <ol>
        {top.map((s, i) => {
          const name = sourceText(s)
          const p = parts(s)
          return (
            <li key={`${s.name}|${s.tld}`} className="relative">
              <Link
                to={href(s)}
                className="row"
                aria-label={t('plat.aria', { name, n: nf.format(s.count), i: pct(s.interviewed / s.count), r: pct(s.rejected / s.count) })}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                <span className={cn('lbl', `k-${s.kind}`)}><span className="kind">{t(`kindShort.${s.kind}`)}</span><span className="truncate">{name}</span></span>
                <span className="stack" aria-hidden="true">
                  {PARTS.map((k) => p[k] > 0 && <span key={k} className="pseg" style={{ ...partColor(k), flexGrow: p[k] }} />)}
                </span>
                <span className="n"><b><AnimatedNumber value={s.count} /></b></span>
                <span className="r"><AnimatedNumber value={s.interviewed / s.count} format={pct} /></span>
                <span className="r"><AnimatedNumber value={s.rejected / s.count} format={pct} /></span>
              </Link>
              {hover === i && (
                <div className="jtip jplat-tip" role="status">
                  <div className="d">{name}</div>
                  <div className="row wide"><span /><b>{nf.format(s.count)}</b><span className="nm">{t('plat.applied')}</span><span /></div>
                  {PARTS.map((k) => (
                    <div key={k} className="row wide" style={partColor(k)}>
                      <span className="key" aria-hidden="true" />
                      <b>{nf.format(p[k])}</b>
                      <span className="nm">{t(`plat.${k}`)}</span>
                      <span className="avg">{pct(p[k] / s.count)}</span>
                    </div>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {rest > 0 && (
        <Button variant="ghost" size="sm" className="jplat-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {all ? t('plat.showLess') : t('plat.showMore', { count: rest })}
        </Button>
      )}
    </div>
  )
}

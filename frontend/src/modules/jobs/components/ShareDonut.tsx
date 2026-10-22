import { PieChart } from 'lucide-react'
import { useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { intlLocale } from '@/core/i18n/locale'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'
import { personColor } from '@/core/lib/palette'
import { useCountUp } from '@/core/lib/useCountUp'
import { EmptyState } from '@/ui/display'
import { useT } from '@/modules/jobs/i18n'
import type { Series } from '@/modules/jobs/types'

const SIZE = 176
const THICK = 22
const R = (SIZE - THICK) / 2 - 2
const C = 2 * Math.PI * R
const GAP = 2 // surface gap between segments, in px along the ring

const pct = (v: number) => new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(v)

/** Each profile's share of the period's applications; total in the center, legend with counts and percentages. */
export function ShareDonut({ series, dim }: { series: Series[]; dim?: boolean }) {
  const t = useT()
  const [hover, setHover] = useState<string | null>(null)
  const center = useRef<SVGTextElement>(null)
  const items = series.map((s) => ({ id: s.profile_id, name: s.full_name, color: s.color, value: s.total }))
  const total = items.reduce((a, i) => a + i.value, 0)
  const counted = useCountUp(total, center)

  if (total === 0) {
    return <EmptyState icon={PieChart} title={t('donut.empty')} className="py-12!">{t.rich('chart.emptyBody', { a: (c) => <Link to="/jobs/profiles">{c}</Link> })}</EmptyState>
  }

  const segs = items.filter((i) => i.value > 0)
  const gap = segs.length > 1 ? GAP : 0
  const lens = segs.map((i) => (i.value / total) * C)
  const arcs = segs.map((i, k) => ({
    ...i,
    offset: -lens.slice(0, k).reduce((a, l) => a + l, 0),
    len: Math.max(lens[k] - gap, 0.5),
  }))
  const h = hover ? items.find((i) => i.id === hover) : undefined

  return (
    <div className={cn('donut-wrap', dim && 'is-dim')}>
      <div className={cn('donut', hover && 'hovering')}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={t('donut.aria', { total: nf.format(total) })}>
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {arcs.map((a, k) => (
              <circle
                key={a.id}
                className={cn('seg', hover === a.id && 'on')}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                strokeWidth={THICK}
                strokeDasharray={`${a.len} ${C}`}
                strokeDashoffset={a.offset}
                style={{ '--c': personColor(a.color), '--i': k, '--t': `${THICK}px` } as CSSProperties}
                onPointerEnter={() => setHover(a.id)}
                onPointerLeave={() => setHover(null)}
              />
            ))}
          </g>
          <text ref={center} className={cn('c-v', counted.moving && 'moving')} x={SIZE / 2} y={SIZE / 2 + 4} textAnchor="middle">{nf.format(h ? h.value : Math.round(counted.shown))}</text>
          <text className="c-l" x={SIZE / 2} y={SIZE / 2 + 24} textAnchor="middle">{h ? pct(h.value / total) : t('donut.total')}</text>
        </svg>
      </div>
      <ul className="dlegend">
        {items.map((i) => (
          <li
            key={i.id}
            className={cn(hover === i.id && 'on', i.value === 0 && 'zero')}
            onPointerEnter={() => i.value > 0 && setHover(i.id)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="pdot" style={{ '--c': personColor(i.color) } as CSSProperties} />
            <span className="nm">{i.name}</span>
            <b>{nf.format(i.value)}</b>
            <span className="pct">{pct(i.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { areaPath, smoothPath } from '@/core/lib/chart'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { MagicCard } from '@/ui/magic/MagicCard'

/** Headline number card (a number counts up) on a Magic UI spotlight card. Pass `to` to make it a link, `spark` for a trend line. */
export function Kpi({ icon: Icon, label, value, hint, spark, to }: {
  icon: LucideIcon
  label: string
  value: ReactNode
  hint?: ReactNode
  spark?: number[]
  to?: string
}) {
  const body = (
    <>
      <div className="kpi-head">
        <span className="kpi-ico"><Icon size={16} /></span>
        <span className="kpi-label">{label}</span>
        {to && <ArrowUpRight size={15} className="kpi-go" />}
      </div>
      <div className="kpi-row">
        <div className="kpi-value">{typeof value === 'number' ? <AnimatedNumber value={value} /> : value}</div>
        {spark && spark.length > 1 && <Sparkline data={spark} />}
      </div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </>
  )
  const card = <MagicCard className="card" contentClassName="kpi">{body}</MagicCard>
  return to ? <Link to={to} className="kpi-link">{card}</Link> : card
}

export function KpiSkeleton() {
  return (
    <div className="card kpi">
      <div className="skeleton w-1/2" />
      <div className="skeleton mt-3 h-7! w-1/3" />
    </div>
  )
}

/** Tiny single-series trend line (decorative; the value is in the card). */
/** A small trend: a smooth line over a soft wash, drawn in on mount, its latest point pulsing. */
function Sparkline({ data }: { data: number[] }) {
  const gid = `spark-${useId().replace(/:/g, '')}`
  const w = 96
  const h = 32
  const max = Math.max(...data, 1)
  const step = w / (data.length - 1)
  const pts = data.map((v, i) => [i * step, h - 4 - (v / max) * (h - 8)] as const)
  const line = smoothPath(pts)
  const [ex, ey] = pts[pts.length - 1]
  return (
    <span className="spark" aria-hidden="true">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop className="spark-wash-top" offset="0" />
            <stop className="spark-wash-end" offset="1" />
          </linearGradient>
        </defs>
        <path d={areaPath(line, 0, w, h)} className="spark-area" fill={`url(#${gid})`} />
        <path d={line} className="spark-line" />
        <circle className="spark-dot" cx={ex} cy={ey} r={3} />
      </svg>
      <span className="spark-pulse" style={{ left: `${(ex / w) * 100}%`, top: `${(ey / h) * 100}%` }} />
    </span>
  )
}

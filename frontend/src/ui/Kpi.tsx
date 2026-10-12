import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** Headline number card. Pass `to` to make it a link, `spark` for a trend line. */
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
        <div className="kpi-value">{value}</div>
        {spark && spark.length > 1 && <Sparkline data={spark} />}
      </div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </>
  )
  return to ? <Link to={to} className="card kpi is-link">{body}</Link> : <div className="card kpi">{body}</div>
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
function Sparkline({ data }: { data: number[] }) {
  const w = 96
  const h = 32
  const max = Math.max(...data, 1)
  const step = w / (data.length - 1)
  const pts = data.map((v, i) => [i * step, h - 2 - (v / max) * (h - 4)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`${line} L${w},${h} L0,${h} Z`} className="spark-area" />
      <path d={line} className="spark-line" />
    </svg>
  )
}

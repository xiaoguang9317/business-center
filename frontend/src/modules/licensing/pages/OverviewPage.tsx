import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, Ban, Check, KeyRound, Plus, ShieldCheck, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { REASON_LABELS } from '@/modules/licensing/api/verify'
import { fmtDateTime, nf, relTime } from '@/core/lib/format'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'
import { statsQuery } from '@/modules/licensing/api/stats'
import { IssuedChart } from '@/modules/licensing/components/IssuedChart'

export function OverviewPage() {
  const { data: s, error, refetch } = useQuery(statsQuery)
  const can = useCan()
  const header = (
    <PageHeader
      title="Licensing overview"
      subtitle="Issued licenses, verification health and recent activity."
      actions={can(P.LicensesCreate) && <LinkButton to="/licensing/licenses/new" variant="primary"><Plus size={15} /> New license</LinkButton>}
    />
  )

  if (error && !s) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title="Could not load the dashboard" action={<Button onClick={() => refetch()}>Retry</Button>}>{error.message}</EmptyState></Card>
      </>
    )
  }
  if (!s) {
    return (
      <>
        {header}
        <div className="stats">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="card stat">
              <Skeleton className="w-1/2" />
              <Skeleton className="mt-4 h-7! w-1/3" />
            </div>
          ))}
        </div>
      </>
    )
  }

  const issued14 = s.issued_by_day.reduce((a, d) => a + d.count, 0)
  const passRate = s.verifications_24h
    ? Math.round(((s.verifications_24h - s.failed_verifications_24h) / s.verifications_24h) * 100)
    : null

  return (
    <>
      {header}
      <div className="stats">
        <Stat icon={KeyRound} label="Total licenses" value={s.licenses}>
          across <b>{nf.format(s.products)}</b> product{s.products === 1 ? '' : 's'}
        </Stat>
        <Stat icon={Check} label="Active" value={s.active}>
          {s.expiring_soon ? <><b className="warn">{s.expiring_soon}</b> expiring within 30 days</> : 'none expiring soon'}
        </Stat>
        <Stat icon={Ban} label="Revoked / expired" value={s.revoked + s.expired}>
          <b>{s.revoked}</b> revoked · <b>{s.expired}</b> expired
        </Stat>
        <Stat icon={Activity} label="Verifications (24h)" value={s.verifications_24h}>
          {passRate === null ? 'no checks yet' : <><b className={passRate >= 90 ? 'good' : 'bad'}>{passRate}%</b> passed · {s.failed_verifications_24h} failed</>}
        </Stat>
      </div>

      <div className="grid-2">
        <Card>
          <CardHeader title="Licenses issued" subtitle="Last 14 days" />
          <div className="chart-summary pt-4">
            <div><span>Issued</span><b>{nf.format(issued14)}</b></div>
            <div><span>Daily average</span><b>{(issued14 / 14).toFixed(1)}</b></div>
            <div><span>Busiest day</span><b>{Math.max(0, ...s.issued_by_day.map((d) => d.count))}</b></div>
          </div>
          <div className="card-body pt-2!">
            <IssuedChart data={s.issued_by_day} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Recent verifications" subtitle="Latest checks against the API" action={can(P.VerifyUse) && <LinkButton to="/licensing/verify" size="sm">Verify</LinkButton>} />
          {s.recent_verifications.length ? (
            <ul className="activity">
              {s.recent_verifications.map((v, i) => {
                const ok = v.result === 'valid'
                return (
                  <li key={i}>
                    <span className={`dot ${ok ? 'valid' : 'invalid'}`}>{ok ? <Check /> : <X />}</span>
                    <div className="what">
                      <b>{v.license_key || '—'}</b>
                      <span>{ok ? [v.product_name, v.customer].filter(Boolean).join(' · ') : REASON_LABELS[v.result] ?? v.result}</span>
                    </div>
                    <time dateTime={v.created_at} title={fmtDateTime(v.created_at)}>{relTime(v.created_at)}</time>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState icon={ShieldCheck} title="No verifications yet" className="py-10!">
              Checks made through the verify API show up here.
            </EmptyState>
          )}
        </Card>
      </div>
    </>
  )
}

function Stat({ icon: Icon, label, value, children }: { icon: LucideIcon; label: string; value: number; children: ReactNode }) {
  return (
    <div className="card stat">
      <div className="k">
        <span className="ico"><Icon /></span>
        {label}
      </div>
      <div className="v">{nf.format(value)}</div>
      <div className="s">{children}</div>
    </div>
  )
}

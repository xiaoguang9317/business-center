import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, Ban, Check, KeyRound, Plus, ShieldCheck, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button, LinkButton } from '@/ui/Button'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { MagicCard } from '@/ui/magic/MagicCard'
import { LiveBadge } from '@/ui/LiveBadge'
import { reasonLabel } from '@/modules/licensing/api/verify'
import { useT } from '@/modules/licensing/i18n'
import { fmtDateTime, nf, relTime } from '@/core/lib/format'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'
import { statsQuery } from '@/modules/licensing/api/stats'
import { IssuedChart } from '@/modules/licensing/components/IssuedChart'

export function OverviewPage() {
  const { data: s, error, refetch, dataUpdatedAt, isFetching } = useQuery(statsQuery)
  const can = useCan()
  const t = useT()
  const header = (
    <PageHeader
      title={t('overview.title')}
      subtitle={t('overview.subtitle')}
      actions={
        <>
          {s && <LiveBadge updatedAt={dataUpdatedAt} fetching={isFetching} />}
          {can(P.LicensesCreate) && <LinkButton to="/licensing/licenses/new" variant="primary"><Plus size={15} /> {t('common.newLicense')}</LinkButton>}
        </>
      }
    />
  )

  if (error && !s) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('overview.loadError')} action={<Button onClick={() => refetch()}>{t('common.retry')}</Button>}>{error.message}</EmptyState></Card>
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
        <Stat icon={KeyRound} label={t('stat.total')} value={s.licenses}>
          {t.rich('stat.across', { b: (c) => <b>{c}</b> }, { count: s.products, n: nf.format(s.products) })}
        </Stat>
        <Stat icon={Check} label={t('stat.active')} value={s.active}>
          {s.expiring_soon
            ? t.rich('stat.expiring', { w: (c) => <b className="warn">{c}</b> }, { count: s.expiring_soon })
            : t('stat.noneExpiring')}
        </Stat>
        <Stat icon={Ban} label={t('stat.revokedExpired')} value={s.revoked + s.expired}>
          {t.rich('stat.revokedExpiredDetail', { b: (c) => <b>{c}</b> }, { revoked: s.revoked, expired: s.expired })}
        </Stat>
        <Stat icon={Activity} label={t('stat.verifications')} value={s.verifications_24h}>
          {passRate === null
            ? t('kpi.noChecks')
            : t.rich('stat.passedFailed', { r: (c) => <b className={passRate >= 90 ? 'good' : 'bad'}>{c}</b> }, { rate: passRate, failed: s.failed_verifications_24h })}
        </Stat>
      </div>

      <div className="grid-2">
        <Card>
          <CardHeader title={t('chart.title')} subtitle={t('chart.subtitle')} />
          <div className="chart-summary pt-4">
            <div><span>{t('chart.issued')}</span><b><AnimatedNumber value={issued14} /></b></div>
            <div><span>{t('chart.avg')}</span><b><AnimatedNumber value={issued14 / 14} format={(v) => v.toFixed(1)} /></b></div>
            <div><span>{t('chart.busiest')}</span><b><AnimatedNumber value={Math.max(0, ...s.issued_by_day.map((d) => d.count))} /></b></div>
          </div>
          <div className="card-body pt-2!">
            <IssuedChart data={s.issued_by_day} />
          </div>
        </Card>

        <Card>
          <CardHeader title={t('recent.title')} subtitle={t('recent.subtitle')} action={can(P.VerifyUse) && <LinkButton to="/licensing/verify" size="sm">{t('nav.verify')}</LinkButton>} />
          {s.recent_verifications.length ? (
            <ul className="activity">
              {s.recent_verifications.map((v, i) => {
                const ok = v.result === 'valid'
                return (
                  <li key={i}>
                    <span className={`dot ${ok ? 'valid' : 'invalid'}`}>{ok ? <Check /> : <X />}</span>
                    <div className="what">
                      <b>{v.license_key || '—'}</b>
                      <span>{ok ? [v.product_name, v.customer].filter(Boolean).join(' · ') : reasonLabel(v.result)}</span>
                    </div>
                    <time dateTime={v.created_at} title={fmtDateTime(v.created_at)}>{relTime(v.created_at)}</time>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState icon={ShieldCheck} title={t('recent.empty')} className="py-10!">
              {t('recent.emptyApi')}
            </EmptyState>
          )}
        </Card>
      </div>
    </>
  )
}

function Stat({ icon: Icon, label, value, children }: { icon: LucideIcon; label: string; value: number; children: ReactNode }) {
  return (
    <MagicCard className="card stat">
      <div className="k">
        <span className="ico"><Icon /></span>
        {label}
      </div>
      <div className="v"><AnimatedNumber value={value} /></div>
      <div className="s">{children}</div>
    </MagicCard>
  )
}

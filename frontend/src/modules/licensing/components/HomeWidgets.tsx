import { useQuery } from '@tanstack/react-query'
import { Activity, Check, KeyRound, ShieldCheck, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router'
import { Kpi, KpiSkeleton } from '@/ui/Kpi'
import { Card, CardHeader, EmptyState } from '@/ui/display'
import { LinkButton } from '@/ui/Button'
import { fmtDateTime, nf, relTime } from '@/core/lib/format'
import { statsQuery } from '@/modules/licensing/api/stats'
import { reasonLabel } from '@/modules/licensing/api/verify'
import { useT } from '@/modules/licensing/i18n'

/** KPI cards for the home strip. */
export function LicensingKpis() {
  const { data: s } = useQuery(statsQuery)
  const t = useT()
  if (!s) return <><KpiSkeleton /><KpiSkeleton /><KpiSkeleton /></>
  const issued14 = s.issued_by_day.reduce((a, d) => a + d.count, 0)
  const passRate = s.verifications_24h ? Math.round(((s.verifications_24h - s.failed_verifications_24h) / s.verifications_24h) * 100) : null
  return (
    <>
      <Kpi
        icon={KeyRound}
        label={t('kpi.active')}
        value={nf.format(s.active)}
        hint={s.expiring_soon
          ? t.rich('kpi.expiring', { b: (c) => <b className="text-warn">{c}</b> }, { count: s.expiring_soon })
          : t('kpi.issuedTotal', { n: nf.format(s.licenses) })}
        to="/licensing/licenses?state=active"
      />
      <Kpi
        icon={Sparkles}
        label={t('kpi.issued14')}
        value={nf.format(issued14)}
        spark={s.issued_by_day.map((d) => d.count)}
        to="/licensing"
      />
      <Kpi
        icon={Activity}
        label={t('kpi.verifications24h')}
        value={nf.format(s.verifications_24h)}
        hint={passRate === null
          ? t('kpi.noChecks')
          : t.rich('kpi.passed', { b: (c) => <b className={passRate >= 90 ? 'text-good' : 'text-bad'}>{c}</b> }, { rate: passRate })}
        to="/licensing/verify"
      />
    </>
  )
}

/** Latest verification checks. */
export function RecentVerificationsPanel() {
  const { data: s } = useQuery(statsQuery)
  const t = useT()
  return (
    <Card className="h-full">
      <CardHeader title={t('recent.title')} subtitle={t('recent.subtitleHome')} action={<LinkButton to="/licensing" size="sm">{t('recent.open')}</LinkButton>} />
      {!s ? (
        <div className="h-40" />
      ) : s.recent_verifications.length ? (
        <ul className="activity">
          {s.recent_verifications.slice(0, 6).map((v, i) => {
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
          {t.rich('recent.emptyHome', { a: (c) => <Link to="/licensing/signing-key">{c}</Link> })}
        </EmptyState>
      )}
    </Card>
  )
}

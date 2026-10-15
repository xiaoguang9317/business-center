import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BriefcaseBusiness, CalendarCheck, CalendarDays, MessageSquareX, PartyPopper, RefreshCw, Send, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDateTime, nf, relTime } from '@/core/lib/format'
import { Button, LinkButton, Spinner } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { profilesQuery, statsQuery, useSync } from '@/modules/jobs/api'
import { ApplicationsChart } from '@/modules/jobs/components/ApplicationsChart'
import { ProfileName } from '@/modules/jobs/components/bits'
import { RecentApplications } from '@/modules/jobs/components/RecentApplications'
import { ShareDonut } from '@/modules/jobs/components/ShareDonut'
import { useT } from '@/modules/jobs/i18n'
import { responseRate } from '@/modules/jobs/lib/stages'
import { useRunSync } from '@/modules/jobs/lib/sync'
import { P } from '@/modules/jobs/permissions'
import type { Stats } from '@/modules/jobs/types'

const RANGES = ['7', '30', '90'] as const
type Range = (typeof RANGES)[number]

// the background "stale only" sync runs at most once a minute, however often the page opens
let lastAutoSync = 0

export function DashboardPage() {
  const t = useT()
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const range: Range = (RANGES as readonly string[]).includes(params.get('days') ?? '') ? (params.get('days') as Range) : '30'
  const days = Number(range)
  const stats = useQuery(statsQuery(days))
  const profiles = useQuery(profilesQuery)
  const auto = useSync()
  const manual = useRunSync()
  const s = stats.data

  const { mutate: autoSync } = auto
  useEffect(() => {
    if (Date.now() - lastAutoSync < 60_000) return
    lastAutoSync = Date.now()
    autoSync({ stale_only: true })
  }, [autoSync])

  const setRange = (v: Range) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v === '30') n.delete('days')
      else n.set('days', v)
      return n
    }, { replace: true })

  const header = (
    <PageHeader
      title={t('dash.title')}
      subtitle={t('dash.subtitle')}
      actions={can(P.Manage) && (
        <Button variant="primary" onClick={() => manual.run()} loading={manual.pending} loadingText={t('sync.running')} title={t('sync.firstHint')}>
          <RefreshCw size={15} /> {t('sync.now')}
        </Button>
      )}
    />
  )

  const bar = (
    <div className="jobs-bar">
      <Segmented label={t('dash.range')} value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: t('dash.days', { n: r }) }))} />
      <span className="jobs-sync-state" aria-live="polite">
        {auto.isPending || manual.pending ? (
          <><Spinner /> {manual.pending ? t('sync.running') : t('sync.checking')}</>
        ) : s ? (
          <>
            <CalendarCheck size={14} />
            {s.last_synced_at ? <span title={fmtDateTime(s.last_synced_at)}>{t('sync.last', { time: relTime(s.last_synced_at) })}</span> : t('sync.never')}
            {s.mailboxes > 0 && <span className="muted">· {t('sync.mailboxes', { count: s.mailboxes })}</span>}
          </>
        ) : null}
      </span>
      {s && s.failing_mailboxes > 0 && (
        <span className="jobs-warn" role="status">
          <AlertTriangle size={14} />
          <span>{t.rich('sync.failing', { b: (c) => <b>{c}</b> }, { count: s.failing_mailboxes })}</span>
          <Link to="/jobs/profiles">{t('sync.checkProfiles')}</Link>
        </span>
      )}
    </div>
  )

  if (stats.error && !s) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('dash.loadFailed')} action={<Button onClick={() => stats.refetch()}>{t('common.retry')}</Button>}>{stats.error.message}</EmptyState></Card>
      </>
    )
  }

  if (s && !s.series.length) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Users}
            title={t('dash.noProfiles')}
            action={can(P.Manage) && <LinkButton variant="primary" to="/jobs/profiles?new=1"><UserPlus size={15} /> {t('dash.createProfile')}</LinkButton>}
          >
            {t('dash.noProfilesBody')}
          </EmptyState>
        </Card>
      </>
    )
  }

  const dim = stats.isPlaceholderData
  return (
    <>
      {header}
      {bar}
      {!s ? (
        <div className="jobs-kpis">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card stat"><Skeleton className="w-1/2" /><Skeleton className="mt-4 h-7! w-1/3" /></div>
          ))}
        </div>
      ) : (
        <Kpis s={s} days={days} />
      )}

      <div className="jobs-grid">
        <Card>
          <CardHeader title={t('chart.title')} subtitle={t('chart.subtitle', { n: days })} />
          <div className="pt-3 pb-2">
            {s ? <ApplicationsChart dates={s.dates} series={s.series} dim={dim} /> : <div className="h-[300px] px-5"><Skeleton className="h-full!" /></div>}
          </div>
        </Card>
        <Card>
          <CardHeader title={t('donut.title')} subtitle={t('donut.subtitle', { n: days })} />
          {s ? <ShareDonut series={s.series} dim={dim} /> : <div className="h-[220px] p-5"><Skeleton className="h-full!" /></div>}
        </Card>
      </div>

      <div className="jobs-grid">
        <Card>
          <CardHeader title={t('byProfile.title')} subtitle={t('byProfile.subtitle', { n: days })} />
          {!s ? (
            <div className="p-5"><Skeleton /><Skeleton className="mt-3" /></div>
          ) : (
            <div className={dim ? 'table-wrap is-dim' : 'table-wrap'}>
              <table className="t">
                <thead>
                  <tr>
                    <th>{t('th.profile')}</th>
                    <th>{t('th.role')}</th>
                    <th>{t('th.location')}</th>
                    <th className="num">{t('stage.applied')}</th>
                    <th className="num">{t('stage.interview')}</th>
                    <th className="num">{t('stage.rejected')}</th>
                    <th className="num">{t('stage.offer')}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.series.map((x) => {
                    const p = profiles.data?.find((pr) => pr.id === x.profile_id)
                    return (
                      <tr key={x.profile_id} className="cursor-default!">
                        <td><Link to={`/jobs/applications?profile=${x.profile_id}`} className="jobs-plain"><ProfileName name={x.full_name} color={x.color} /></Link></td>
                        <td className="max-w-[180px] truncate">{p?.role || <span className="muted">—</span>}</td>
                        <td className="max-w-[160px] truncate">{p?.location || <span className="muted">—</span>}</td>
                        <td className="num font-semibold">{nf.format(x.totals.applied)}</td>
                        <td className="num">{nf.format(x.totals.interview)}</td>
                        <td className="num">{nf.format(x.totals.rejected)}</td>
                        <td className="num">{nf.format(x.totals.offer)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title={t('recent.title')} subtitle={t('recent.subtitle')} action={<LinkButton to="/jobs/applications" size="sm">{t('recent.all')}</LinkButton>} />
          <RecentApplications limit={10} />
        </Card>
      </div>
    </>
  )
}

function Kpis({ s, days }: { s: Stats; days: number }) {
  const t = useT()
  const tot = s.totals
  const rate = responseRate(tot)
  const share = (v: number) => (tot.applied > 0 ? t('kpi.ofApplied', { rate: Math.round((v / tot.applied) * 100) }) : t('kpi.inPeriod'))
  return (
    <div className="jobs-kpis">
      <Stat icon={Send} label={t('kpi.applied')} value={tot.applied}>
        {t('kpi.appliedHint', { n: days })}
        {rate !== null && <> · {t.rich('kpi.response', { b: (c) => <b>{c}</b> }, { rate })}</>}
      </Stat>
      <Stat icon={BriefcaseBusiness} label={t('kpi.today')} value={tot.today}>{t('kpi.todayHint')}</Stat>
      <Stat icon={CalendarDays} label={t('kpi.week')} value={tot.week}>{t('kpi.weekHint')}</Stat>
      <Stat icon={CalendarCheck} label={t('kpi.interviews')} value={tot.interview}>{share(tot.interview)}</Stat>
      <Stat icon={MessageSquareX} label={t('kpi.rejections')} value={tot.rejected}>{share(tot.rejected)}</Stat>
      <Stat icon={PartyPopper} label={t('kpi.offers')} value={tot.offer}>{share(tot.offer)}</Stat>
    </div>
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

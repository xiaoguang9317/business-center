import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BriefcaseBusiness, CalendarCheck, CalendarDays, Filter, MessageSquareReply, MessageSquareX, PartyPopper, Plus, Puzzle, Send, UserPlus, Users, X, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { PageHeader } from '@/core/layout/PageHeader'
import { nf } from '@/core/lib/format'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Segmented } from '@/ui/inputs'
import { profilesQuery, statsQuery, type StatsFilter } from '@/modules/jobs/api'
import { ApplicationsChart } from '@/modules/jobs/components/ApplicationsChart'
import { HourlyCard } from '@/modules/jobs/components/HourlyChart'
import { ProfileName, RegionBadge } from '@/modules/jobs/components/bits'
import { RecentApplications } from '@/modules/jobs/components/RecentApplications'
import { ShareDonut } from '@/modules/jobs/components/ShareDonut'
import { SourceBars } from '@/modules/jobs/components/SourceBars'
import { StageFunnel } from '@/modules/jobs/components/StageFunnel'
import { useT } from '@/modules/jobs/i18n'
import { REGIONS, isRegion, regionLabel } from '@/modules/jobs/lib/regions'
import { STAGES, interviews, responseRate, stageLabel } from '@/modules/jobs/lib/stages'
import { P } from '@/modules/jobs/permissions'
import type { Stats } from '@/modules/jobs/types'

const RANGES = ['7', '30', '90'] as const
type Range = (typeof RANGES)[number]

export function DashboardPage() {
  const t = useT()
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const range: Range = (RANGES as readonly string[]).includes(params.get('days') ?? '') ? (params.get('days') as Range) : '30'
  const days = Number(range)
  const profiles = useQuery(profilesQuery)
  const qRegion = params.get('region') ?? ''
  const region = isRegion(qRegion) ? qRegion : ''
  const regionProfiles = (profiles.data ?? []).filter((p) => !region || p.location === region)
  const qProfile = params.get('profile') ?? ''
  // a profile outside the chosen region (or one that no longer exists) is dropped once profiles are known
  const profile = qProfile && (!profiles.data || regionProfiles.some((p) => p.id === qProfile)) ? qProfile : ''
  const filter: StatsFilter = { region, profile }
  const filtered = !!(region || profile)
  const stats = useQuery(statsQuery(days, filter))
  const s = stats.data

  const setParam = (key: string, v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set(key, v)
      else n.delete(key)
      return n
    }, { replace: true })

  // keep the URL honest when the profile was reset
  useEffect(() => {
    if (qProfile && !profile && profiles.data) setParam('profile', '')
    if (qRegion && !region) setParam('region', '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qProfile, profile, qRegion, region, profiles.data])

  const setRegion = (v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set('region', v)
      else n.delete('region')
      const keep = profiles.data?.find((x) => x.id === n.get('profile'))
      if (keep && v && keep.location !== v) n.delete('profile')
      return n
    }, { replace: true })

  const clearFilters = () =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.delete('region')
      n.delete('profile')
      return n
    }, { replace: true })

  const profileName = profiles.data?.find((p) => p.id === profile)?.full_name
  const filterText = [region && regionLabel(region), profile && (profileName ?? '…')].filter(Boolean).join(' · ')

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
      actions={can(P.Manage) && <LinkButton to="/jobs/applications?new=1"><Plus size={15} /> {t('apps.add')}</LinkButton>}
    />
  )

  if (stats.error && !s) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('dash.loadFailed')} action={<Button onClick={() => stats.refetch()}>{t('common.retry')}</Button>}>{stats.error.message}</EmptyState></Card>
      </>
    )
  }

  if (s && !s.series.length && !filtered) {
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
  const profilesLink = (c: ReactNode) => <Link to="/jobs/profiles">{c}</Link>
  return (
    <>
      {header}
      <div className="jobs-bar">
        <Segmented label={t('dash.range')} value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: t('dash.days', { n: r }) }))} />
        <div className="jobs-filters">
          <select className="select" aria-label={t('filter.region')} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">{t('filter.allRegions')}</option>
            {REGIONS.map((r) => <option key={r} value={r}>{regionLabel(r)}</option>)}
          </select>
          <select className="select" aria-label={t('filter.profile')} value={profile} onChange={(e) => setParam('profile', e.target.value)}>
            <option value="">{t('filter.allProfiles')}</option>
            {regionProfiles.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            {profiles.data && !regionProfiles.length && <option value="" disabled>{t('filter.noneInRegion')}</option>}
          </select>
        </div>
        {filtered && (
          <span className="jobs-filtered" role="status">
            <Filter size={13} aria-hidden="true" />
            <span className="what">{t('filter.active', { what: filterText })}</span>
            <button type="button" onClick={clearFilters} aria-label={t('filter.clear')} title={t('filter.clear')}><X size={14} /></button>
          </span>
        )}
      </div>
      {!s ? (
        <div className="jobs-kpis">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="card stat"><Skeleton className="w-1/2" /><Skeleton className="mt-4 h-7! w-1/3" /></div>
          ))}
        </div>
      ) : (
        <Kpis s={s} days={days} />
      )}

      {s && filtered && !s.series.length && (
        <Card className="mb-4">
          <EmptyState icon={Filter} title={t('filter.emptyTitle')} action={<Button onClick={clearFilters}><X size={15} /> {t('filter.clear')}</Button>}>
            {t('filter.emptyBody')}
          </EmptyState>
        </Card>
      )}

      {s && s.totals.total === 0 && (!filtered || s.series.length > 0) && (
        <Card className="mb-4">
          <EmptyState
            icon={Puzzle}
            title={t('dash.noAppsTitle', { n: days })}
            action={<LinkButton variant="primary" to="/jobs/profiles"><Puzzle size={15} /> {t('apps.setupExtension')}</LinkButton>}
          >
            {t.rich('dash.noAppsBody', { a: profilesLink })}
          </EmptyState>
        </Card>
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

      <HourlyCard filter={filter} />

      <div className="jobs-grid even">
        <Card>
          <CardHeader title={t('funnel.title')} subtitle={t('funnel.subtitle', { n: days })} />
          {s ? <StageFunnel stages={s.totals.stages} total={s.totals.total} dim={dim} /> : <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>}
        </Card>
        <Card>
          <CardHeader title={t('sources.title')} subtitle={t('sources.subtitle', { n: days })} />
          {s ? <SourceBars sources={s.sources ?? []} total={s.totals.total} dim={dim} /> : <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>}
        </Card>
      </div>

      <div className="jobs-grid">
        <Card>
          <CardHeader title={t('byProfile.title')} subtitle={t('byProfile.subtitle', { n: days })} />
          {!s ? (
            <div className="p-5"><Skeleton /><Skeleton className="mt-3" /></div>
          ) : (
            <div className={dim ? 'table-wrap is-dim' : 'table-wrap'}>
              <table className="t jobs-byprofile">
                <thead>
                  <tr>
                    <th>{t('th.profile')}</th>
                    <th className="num">{t('th.total')}</th>
                    {STAGES.map((st) => <th key={st} className="num">{stageLabel(st)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {s.series.map((x) => {
                    const p = profiles.data?.find((pr) => pr.id === x.profile_id)
                    return (
                      <tr key={x.profile_id} className="cursor-default!">
                        <td className="max-w-[220px]">
                          <Link to={`/jobs/applications?profile=${x.profile_id}`} className="jobs-plain"><ProfileName name={x.full_name} color={x.color} /></Link>
                          {p && (
                            <div className="sub jobs-profmeta">
                              <RegionBadge region={p.location} />
                              {p.role && <span className="truncate">{p.role}</span>}
                            </div>
                          )}
                        </td>
                        <td className="num font-semibold">{nf.format(x.total)}</td>
                        {STAGES.map((st) => {
                          const v = x.stages?.[st] ?? 0
                          return <td key={st} className={v ? 'num' : 'num muted'}>{nf.format(v)}</td>
                        })}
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
          <RecentApplications limit={10} profile={profile || undefined} />
        </Card>
      </div>
    </>
  )
}

function Kpis({ s, days }: { s: Stats; days: number }) {
  const t = useT()
  const tot = s.totals
  const st = tot.stages
  const rate = responseRate(st, tot.total)
  const share = (v: number) => (tot.total > 0 ? t('kpi.ofTotal', { rate: Math.round((v / tot.total) * 100) }) : t('kpi.inPeriod'))
  return (
    <div className="jobs-kpis">
      <Stat icon={Send} label={t('kpi.total')} value={nf.format(tot.total)}>{t('kpi.totalHint', { n: days })}</Stat>
      <Stat icon={BriefcaseBusiness} label={t('kpi.today')} value={nf.format(tot.today)}>{t('kpi.todayHint')}</Stat>
      <Stat icon={CalendarDays} label={t('kpi.week')} value={nf.format(tot.week)}>{t('kpi.weekHint')}</Stat>
      <Stat icon={CalendarCheck} label={t('kpi.interviews')} value={nf.format(interviews(st))}>{share(interviews(st))}</Stat>
      <Stat icon={PartyPopper} label={t('kpi.offers')} value={nf.format(st.offer ?? 0)}>{share(st.offer ?? 0)}</Stat>
      <Stat icon={MessageSquareX} label={t('kpi.rejections')} value={nf.format(st.rejected ?? 0)}>{share(st.rejected ?? 0)}</Stat>
      <Stat icon={MessageSquareReply} label={t('kpi.response')} value={rate === null ? '—' : `${rate}%`}>{t('kpi.responseHint')}</Stat>
    </div>
  )
}

function Stat({ icon: Icon, label, value, children }: { icon: LucideIcon; label: string; value: string; children: ReactNode }) {
  return (
    <div className="card stat">
      <div className="k">
        <span className="ico"><Icon /></span>
        {label}
      </div>
      <div className="v">{value}</div>
      <div className="s">{children}</div>
    </div>
  )
}

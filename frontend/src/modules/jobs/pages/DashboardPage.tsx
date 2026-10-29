import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BriefcaseBusiness, CalendarCheck, CalendarDays, MessageSquareReply, MessageSquareX, PartyPopper, Plus, Puzzle, Send, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { PageHeader } from '@/core/layout/PageHeader'
import { nf } from '@/core/lib/format'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { MagicCard } from '@/ui/magic/MagicCard'
import { Segmented } from '@/ui/inputs'
import { LiveBadge } from '@/ui/LiveBadge'
import { DotPattern } from '@/ui/magic/DotPattern'
import { ShimmerButton } from '@/ui/magic/ShimmerButton'
import { AnimatedNumber } from '@/ui/AnimatedNumber'
import { profilesQuery, statsQuery } from '@/modules/jobs/api'
import { ApplicationsChart } from '@/modules/jobs/components/ApplicationsChart'
import { HourlyCard } from '@/modules/jobs/components/HourlyChart'
import { ProfileName, RegionBadge } from '@/modules/jobs/components/bits'
import { PlatformResults } from '@/modules/jobs/components/PlatformResults'
import { RecentApplications } from '@/modules/jobs/components/RecentApplications'
import { MatchMeasureToggle, ResumeMatch, type MatchMeasure } from '@/modules/jobs/components/ResumeMatch'
import { ResponseTimesCard } from '@/modules/jobs/components/ResponseTimes'
import { ShareDonut } from '@/modules/jobs/components/ShareDonut'
import { SourceBars } from '@/modules/jobs/components/SourceBars'
import { StageFunnel } from '@/modules/jobs/components/StageFunnel'
import { useT } from '@/modules/jobs/i18n'
import { REGIONS, isRegion, regionLabel } from '@/modules/jobs/lib/regions'
import { STAGES, interviews, responseRate, stageLabel } from '@/modules/jobs/lib/stages'
import { P } from '@/modules/jobs/permissions'
import type { RejectedStep, Stats } from '@/modules/jobs/types'

const RANGES = ['1', '7', '30', '90'] as const // '1' = today
type Range = (typeof RANGES)[number]

export function DashboardPage() {
  const t = useT()
  const can = useCan()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const range: Range = (RANGES as readonly string[]).includes(params.get('days') ?? '') ? (params.get('days') as Range) : '30'
  const days = Number(range)
  // the range in subtitles: "last 30 days" / "in the last 30 days", or "today"
  const last = days === 1 ? t('when.today') : t('when.lastN', { n: days })
  const inLast = days === 1 ? t('when.today') : t('when.inLastN', { n: days })
  const profiles = useQuery(profilesQuery)
  const stats = useQuery(statsQuery(days, { region: '', profile: '' }))
  const s = stats.data
  // the pipeline card has its own profile filter (?pprofile=)
  const qPipe = params.get('pprofile') ?? ''
  const pipeSeries = s?.series.find((x) => x.profile_id === qPipe)
  const pipeProfile = pipeSeries ? qPipe : ''
  // the pipeline's profile also scopes "By source": that profile's own stats (only fetched when one is picked)
  const pipeStats = useQuery({ ...statsQuery(days, { region: '', profile: pipeProfile }), enabled: !!pipeProfile })
  const srcStats = pipeProfile ? (pipeStats.data ?? s) : s
  const srcDim = !!pipeProfile && (!pipeStats.data || pipeStats.isPlaceholderData)
  // rejections by step, for the pipeline's profile (or everyone)
  const rejectedBy: Partial<Record<RejectedStep | '' | 'no_response', number>> = {}
  for (const x of s?.rejected_steps ?? []) if (!pipeProfile || x.profile_id === pipeProfile) rejectedBy[x.step] = (rejectedBy[x.step] ?? 0) + x.count
  const setPipeProfile = (v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set('pprofile', v)
      else n.delete('pprofile')
      return n
    }, { replace: true })

  const [matchMeasure, setMatchMeasure] = useState<MatchMeasure>('avg')
  // "Results by platform" has its own region filter (?platregion=), on top of the pipeline's profile
  const qPlatRegion = params.get('platregion') ?? ''
  const platRegion = isRegion(qPlatRegion) ? qPlatRegion : ''
  const platStats = useQuery({ ...statsQuery(days, { region: platRegion, profile: pipeProfile }), enabled: !!platRegion })
  const plat = platRegion ? (platStats.data ?? srcStats) : srcStats
  const platDim = srcDim || (!!platRegion && (!platStats.data || platStats.isPlaceholderData))
  const platScope = [pipeSeries?.full_name, platRegion && regionLabel(platRegion)].filter(Boolean).join(' · ')
  const setPlatRegion = (v: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set('platregion', v)
      else n.delete('platregion')
      return n
    }, { replace: true })

  const setRange = (v: Range) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v === '30') n.delete('days')
      else n.set('days', v)
      return n
    }, { replace: true })

  const header = (
    <PageHeader
      className="magic-head"
      title={t('dash.title')}
      subtitle={t('dash.subtitle')}
      actions={
        can(P.Manage) && (
          <ShimmerButton className="h-10 px-4 text-[14px]" onClick={() => navigate('/jobs/applications?new=1')}>
            <Plus size={15} /> {t('apps.add')}
          </ShimmerButton>
        )
      }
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
  const profilesLink = (c: ReactNode) => <Link to="/jobs/profiles">{c}</Link>
  return (
    <>
      <div className="page-aura" aria-hidden="true"><DotPattern gap={20} twinkles={16} fade /></div>
      {header}
      <div className="jobs-bar">
        <Segmented label={t('dash.range')} value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: r === '1' ? t('dash.today') : t('dash.days', { n: r }) }))} />
        <LiveBadge updatedAt={stats.dataUpdatedAt} fetching={stats.isFetching} className="ml-auto" />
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

      {s && s.totals.total === 0 && (
        <Card spotlight className="mb-4">
          <EmptyState
            icon={Puzzle}
            title={t('dash.noAppsTitle', { when: inLast })}
            action={<LinkButton variant="primary" to="/jobs/profiles"><Puzzle size={15} /> {t('apps.setupExtension')}</LinkButton>}
          >
            {t.rich('dash.noAppsBody', { a: profilesLink })}
          </EmptyState>
        </Card>
      )}

      <div className="jobs-grid">
        <Card spotlight>
          <CardHeader title={t('chart.title')} subtitle={t('chart.subtitle', { when: last })} />
          <div className="pt-3 pb-2">
            {s ? <ApplicationsChart dates={s.dates} series={s.series} dim={dim} /> : <div className="h-[300px] px-5"><Skeleton className="h-full!" /></div>}
          </div>
        </Card>
        <Card spotlight>
          <CardHeader title={t('donut.title')} subtitle={t('donut.subtitle', { when: inLast })} />
          {s ? <ShareDonut series={s.series} dim={dim} /> : <div className="h-[220px] p-5"><Skeleton className="h-full!" /></div>}
        </Card>
      </div>

      <HourlyCard />

      <div className="jobs-grid even">
        <Card spotlight>
          <CardHeader
            title={t('funnel.title')}
            subtitle={t('funnel.subtitle', { when: inLast })}
            action={
              s && (
                <select className="select jfunnel-profile" aria-label={t('filter.profile')} value={pipeProfile} onChange={(e) => setPipeProfile(e.target.value)}>
                  <option value="">{t('filter.allProfiles')}</option>
                  {s.series.map((x) => <option key={x.profile_id} value={x.profile_id}>{x.full_name}</option>)}
                </select>
              )
            }
          />
          {s ? (
            <StageFunnel stages={pipeSeries ? pipeSeries.stages : s.totals.stages} total={pipeSeries ? pipeSeries.total : s.totals.total} dim={dim} rejectedBy={rejectedBy} />
          ) : (
            <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>
          )}
        </Card>
        <Card spotlight>
          <CardHeader
            title={t('sources.title')}
            subtitle={pipeSeries ? t('sources.subtitleProfile', { when: last, name: pipeSeries.full_name }) : t('sources.subtitle', { when: last })}
          />
          {srcStats ? <SourceBars sources={srcStats.sources ?? []} total={srcStats.totals.total} dim={dim || srcDim} /> : <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>}
        </Card>
      </div>

      <Card spotlight className="mb-4">
        <CardHeader
          title={t('plat.title')}
          subtitle={platScope ? t('plat.subtitleProfile', { when: last, name: platScope }) : t('plat.subtitle', { when: last })}
          action={
            <select className="select jhour-region" aria-label={t('filter.region')} value={platRegion} onChange={(e) => setPlatRegion(e.target.value)}>
              <option value="">{t('filter.allRegions')}</option>
              {REGIONS.map((r) => <option key={r} value={r}>{regionLabel(r)}</option>)}
            </select>
          }
        />
        {plat ? <PlatformResults sources={plat.sources ?? []} dim={dim || platDim} /> : <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>}
      </Card>
      <Card spotlight className="mb-4">
        <CardHeader
          title={t('rm.title')}
          subtitle={pipeSeries ? t('rm.subtitleProfile', { when: last, name: pipeSeries.full_name }) : t('rm.subtitle', { when: last })}
          action={<MatchMeasureToggle value={matchMeasure} onChange={setMatchMeasure} />}
        />
        {srcStats ? <ResumeMatch matches={srcStats.matches ?? []} measure={matchMeasure} dim={dim || srcDim} /> : <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>}
      </Card>
      <ResponseTimesCard />

      <div className="jobs-grid">
        <Card spotlight>
          <CardHeader title={t('byProfile.title')} subtitle={t('byProfile.subtitle', { when: inLast })} />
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
                          <Link to={`/jobs/applications?profile=${x.profile_id}`} className="jobs-plain"><ProfileName name={x.full_name} color={x.color} photoId={p?.photo_id} /></Link>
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
        <Card spotlight>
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
  const st = tot.stages
  const rate = responseRate(st, tot.total)
  const share = (v: number) => (tot.total > 0 ? t('kpi.ofTotal', { rate: Math.round((v / tot.total) * 100) }) : t('kpi.inPeriod'))
  return (
    <div className="jobs-kpis">
      <Stat icon={Send} label={t('kpi.total')} value={<AnimatedNumber value={tot.total} />}>{t('kpi.totalHint', { when: days === 1 ? t('when.today') : t('when.lastN', { n: days }) })}</Stat>
      <Stat icon={BriefcaseBusiness} label={t('kpi.today')} value={<AnimatedNumber value={tot.today} />}>{t('kpi.todayHint')}</Stat>
      <Stat icon={CalendarDays} label={t('kpi.week')} value={<AnimatedNumber value={tot.week} />}>{t('kpi.weekHint')}</Stat>
      <Stat icon={CalendarCheck} label={t('kpi.interviews')} value={<AnimatedNumber value={interviews(st)} />}>{share(interviews(st))}</Stat>
      <Stat icon={PartyPopper} label={t('kpi.offers')} value={<AnimatedNumber value={st.offer ?? 0} />}>{share(st.offer ?? 0)}</Stat>
      <Stat icon={MessageSquareX} label={t('kpi.rejections')} value={<AnimatedNumber value={st.rejected ?? 0} />}>{share(st.rejected ?? 0)}</Stat>
      <Stat icon={MessageSquareReply} label={t('kpi.response')} value={rate === null ? '—' : <AnimatedNumber value={rate} format={(v) => `${Math.round(v)}%`} />}>{t('kpi.responseHint')}</Stat>
    </div>
  )
}

function Stat({ icon: Icon, label, value, children }: { icon: LucideIcon; label: string; value: ReactNode; children: ReactNode }) {
  return (
    <MagicCard className="card stat">
      <div className="k">
        <span className="ico"><Icon /></span>
        {label}
      </div>
      <div className="v">{value}</div>
      <div className="s">{children}</div>
    </MagicCard>
  )
}

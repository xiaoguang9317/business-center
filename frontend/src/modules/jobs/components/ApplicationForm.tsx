import { useQuery } from '@tanstack/react-query'
import { Mail } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '@/core/toast/useToast'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { profilesQuery, useSaveApplication } from '@/modules/jobs/api'
import { useT } from '@/modules/jobs/i18n'
import { defaultZone, toWallInput, wallAt, wallToInstant, zoneOptions } from '@/modules/jobs/lib/applied'
import { AppHistory, InterviewFields } from '@/modules/jobs/components/StageDialogs'
import { parseAts } from '@/modules/jobs/lib/ats'
import { STAGES, STEPS, stageLabel, stepAt, stepLabel } from '@/modules/jobs/lib/stages'
import type { Application, Industry, RejectedStep, Stage } from '@/modules/jobs/types'

const SOURCES = ['LinkedIn', 'Indeed', 'Glassdoor', 'BOSS直聘', '智联招聘', '前程无忧', '猎聘', 'Greenhouse', 'Lever', 'Workday', 'Ashby', 'Manual']

/** Add or edit an application (jobs.manage). */
export function ApplicationForm({ application: a, defaultProfile, onClose }: { application?: Application; defaultProfile?: string; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const save = useSaveApplication()
  const profiles = useQuery(profilesQuery)
  const [browserZone] = useState(defaultZone)
  const origZone = a?.applied_tz || browserZone
  const origWall = a ? (a.applied_at ? toWallInput(a.applied_at) : wallAt(origZone, new Date(a.occurred_at))) : ''
  const [profile, setProfile] = useState(a?.profile_id ?? defaultProfile ?? '')
  const [stage, setStage] = useState<Stage>(a?.stage ?? 'applied')
  const [company, setCompany] = useState(a?.company ?? '')
  const [title, setTitle] = useState(a?.title ?? '')
  const [source, setSource] = useState(a?.source ?? '')
  const [zone, setZone] = useState(origZone)
  const [wall, setWall] = useState(() => origWall || wallAt(origZone))
  const [touched, setTouched] = useState(false)
  const [step, setStep] = useState<RejectedStep>(a?.rejected_step ?? stepAt(a?.stage ?? 'applied'))
  const [ats, setAts] = useState(a?.ats_score == null ? '' : String(a.ats_score))
  const [industry, setIndustry] = useState<Industry | ''>(a?.industry ?? '')

  // the only profile is the obvious choice
  const list = profiles.data ?? []
  const chosen = profile || (list.length === 1 ? list[0].id : '')
  const missingWhat = touched && !company.trim() && !title.trim()
  const instant = wallToInstant(wall, zone)
  const zones = zoneOptions(origZone)

  return (
    <Modal
      title={a ? t('app.editTitle') : t('app.newTitle')}
      description={a?.subject ? <span className="inline-flex items-center gap-1.5"><Mail size={13} /> {t('app.mail', { subject: a.subject, from: a.from })}</span> : undefined}
      confirmLabel={a ? t('common.save') : t('common.add')}
      onClose={onClose}
      onConfirm={async () => {
        setTouched(true)
        const score = parseAts(ats)
        if ((!company.trim() && !title.trim()) || !instant || score === undefined) return false
        // an untouched time keeps the stored instant exactly
        const unchanged = a && wall === origWall && zone === origZone
        const occurred_at = unchanged ? a.occurred_at : instant.toISOString()
        await save.mutateAsync({
          id: a?.id,
          profile_id: chosen,
          stage,
          company: company.trim(),
          title: title.trim(),
          source: source.trim(),
          occurred_at,
          timezone: zone,
          rejected_step: stage === 'rejected' ? step : null,
          ats_score: score,
          industry,
        })
        toast(a ? t('app.saved') : t('app.added'))
      }}
    >
      {profiles.data && !list.length && <p className="m-0 text-[13px] text-warn">{t('app.noProfiles')}</p>}
      <div className="row-2">
        <Field label={t('app.profile')} htmlFor="ja-profile">
          <select id="ja-profile" className="select" value={chosen} onChange={(e) => setProfile(e.target.value)}>
            <option value="" disabled>{t('app.choose')}</option>
            {list.map((p) => <option key={p.id} value={p.id}>{p.full_name}{p.role ? ` · ${p.role}` : ''}</option>)}
          </select>
        </Field>
        <Field label={t('app.stage')} htmlFor="ja-stage">
          <select
            id="ja-stage"
            className="select"
            value={stage}
            onChange={(e) => {
              const next = e.target.value as Stage
              // rejecting from here defaults to the step of the stage it was at
              if (next === 'rejected' && stage !== 'rejected') setStep(stepAt(stage))
              setStage(next)
            }}
          >
            {STAGES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}
          </select>
        </Field>
      </div>
      <div className="row-2">
        <Field label={t('app.company')} htmlFor="ja-company" error={missingWhat ? t('app.needOne') : null}>
          <input id="ja-company" className="input" maxLength={200} value={company} onChange={(e) => setCompany(e.target.value)} />
        </Field>
        <Field label={t('app.title')} htmlFor="ja-title">
          <input id="ja-title" className="input" maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </div>
      {stage === 'rejected' && (
        <Field label={t('reject.title')} htmlFor="ja-step">
          <select id="ja-step" className="select" value={step} onChange={(e) => setStep(e.target.value as RejectedStep)}>
            {STEPS.map((s) => <option key={s} value={s}>{stepLabel(s)}</option>)}
          </select>
        </Field>
      )}
      <InterviewFields ats={ats} setAts={setAts} industry={industry} setIndustry={setIndustry} idPrefix="ja" />
      {touched && parseAts(ats) === undefined && <p className="m-0 -mt-2 text-[13px] text-bad">{t('ats.invalid')}</p>}
      <Field label={<>{t('app.source')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor="ja-source">
        <input id="ja-source" className="input" list="ja-sources" maxLength={60} placeholder={t('app.sourcePh')} value={source} onChange={(e) => setSource(e.target.value)} />
        <datalist id="ja-sources">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
      <div className="row-2">
        <Field label={t('app.date')} htmlFor="ja-date" error={touched && !instant ? t('app.dateInvalid') : null}>
          <input id="ja-date" className="input tabular-nums" type="datetime-local" step="1" value={wall} onChange={(e) => setWall(e.target.value)} />
        </Field>
        <Field label={t('app.timezone')} htmlFor="ja-tz">
          <select id="ja-tz" className="select" value={zone} onChange={(e) => setZone(e.target.value)}>
            {zones.map((z) => <option key={z} value={z}>{z === browserZone ? t('app.yourZone', { zone: z }) : z}</option>)}
          </select>
        </Field>
      </div>
      {a && (
        <Field label={t('hist.title')}>
          <AppHistory id={a.id} />
        </Field>
      )}
    </Modal>
  )
}

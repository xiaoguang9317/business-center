import { useQuery } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { fmtDateTime } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Skeleton } from '@/ui/display'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { historyQuery, useSetStage } from '@/modules/jobs/api'
import { useT } from '@/modules/jobs/i18n'
import { atsBand, parseAts } from '@/modules/jobs/lib/ats'
import { INDUSTRIES, MATCHED, STEPS, appWhat, industryLabel, stageLabel, stepAt, stepLabel } from '@/modules/jobs/lib/stages'
import type { Application, Industry, RejectedStep } from '@/modules/jobs/types'

/** "Rejected" — at which step? Defaults to the step matching the stage it was at. */
export function RejectDialog({ application: a, onClose }: { application: Application; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const setStage = useSetStage()
  const [step, setStep] = useState<RejectedStep>(a.stage === 'rejected' && a.rejected_step ? a.rejected_step : stepAt(a.stage))
  return (
    <Modal
      title={t('reject.title')}
      description={t('reject.desc', { what: appWhat(a) || t('apps.untitled') })}
      confirmLabel={t('reject.confirm')}
      onClose={onClose}
      onConfirm={async () => {
        await setStage.mutateAsync({ id: a.id, stage: 'rejected', rejected_step: step })
        toast(t('reject.done', { step: stepLabel(step) }))
      }}
    >
      <div className="jsteps" role="radiogroup" aria-label={t('reject.title')}>
        {STEPS.map((s, i) => (
          <button key={s} type="button" role="radio" aria-checked={step === s} className={cn('jstep', step === s && 'on')} onClick={() => setStep(s)}>
            <span className="jstep-n" aria-hidden="true">{i + 1}</span>
            <span className="jstep-txt">
              <b>{stepLabel(s)}</b>
              <span>{t(`step.${s}Hint`)}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/** The ATS score and matched industry inputs (shared by the interview dialog and the form). */
export function InterviewFields({ ats, setAts, industry, setIndustry, idPrefix }: {
  ats: string
  setAts: (v: string) => void
  industry: Industry | ''
  setIndustry: (v: Industry | '') => void
  idPrefix: string
}) {
  const t = useT()
  const n = ats === '' ? null : Math.max(0, Math.min(100, Math.round(Number(ats))))
  const band = n === null ? null : atsBand(n)
  return (
    <div className="row-2">
      <Field label={<>{t('ats.label')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor={`${idPrefix}-ats`} hint={band ? t(`ats.${band}`) : t('ats.hint')}>
        <div className="jats">
          <input
            id={`${idPrefix}-ats`}
            className="input tabular-nums"
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            placeholder="0–100"
            value={ats}
            onChange={(e) => setAts(e.target.value)}
          />
          <span className={cn('jats-meter', band && `is-${band}`)} aria-hidden="true">
            <i style={{ '--v': `${n ?? 0}%` } as CSSProperties} />
          </span>
        </div>
      </Field>
      <Field label={<>{t('industry.label')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor={`${idPrefix}-industry`}>
        <select id={`${idPrefix}-industry`} className="select" value={industry} onChange={(e) => setIndustry(e.target.value as Industry | '')}>
          <option value="" disabled hidden>{t('industry.choose')}</option>
          <optgroup label={t('industry.matchedGroup')}>
            {MATCHED.map((i) => <option key={i} value={i}>{t(`industry.${i}.short`)}</option>)}
          </optgroup>
          <option value="not_matched">{industryLabel('not_matched')}</option>
          {/* an industry picked before the choices became Matched / Not matched stays as it was */}
          {industry && !INDUSTRIES.includes(industry) && <option value={industry}>{industryLabel(industry)}</option>}
        </select>
      </Field>
    </div>
  )
}

/** Moving to "Interview": the resume's ATS score and the matched industry (both optional). */
export function InterviewDialog({ application: a, onClose }: { application: Application; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const setStage = useSetStage()
  const [ats, setAts] = useState(a.ats_score === null ? '' : String(a.ats_score))
  const [industry, setIndustry] = useState<Industry | ''>(a.industry)
  const [bad, setBad] = useState(false)
  return (
    <Modal
      title={t('interview.title')}
      description={t('interview.desc', { what: appWhat(a) || t('apps.untitled') })}
      confirmLabel={t('interview.confirm')}
      onClose={onClose}
      onConfirm={async () => {
        const score = parseAts(ats)
        if (score === undefined) {
          setBad(true)
          return false
        }
        await setStage.mutateAsync({ id: a.id, stage: 'interview', ats_score: score, industry })
        toast(t('interview.done'))
      }}
    >
      <InterviewFields ats={ats} setAts={(v) => { setAts(v); setBad(false) }} industry={industry} setIndustry={setIndustry} idPrefix="jid" />
      {bad && <p className="m-0 text-[13px] text-bad">{t('ats.invalid')}</p>}
    </Modal>
  )
}

/** An application's history: each stage change, when, by whom — and where a rejection happened. */
export function AppHistory({ id }: { id: string }) {
  const t = useT()
  const h = useQuery(historyQuery(id))
  if (!h.data) return h.error ? <p className="m-0 text-[13px] text-bad">{h.error.message}</p> : <Skeleton className="h-16!" />
  return (
    <ol className="jhist">
      {h.data.map((e, i) => (
        <li key={i} className={cn(`stage-${e.to_stage}`, i === h.data.length - 1 && 'last')}>
          <span className="jhist-dot" aria-hidden="true" />
          <span className="jhist-main">
            <b>
              {stageLabel(e.to_stage)}
              {e.to_stage === 'rejected' && (e.auto ? <> · {t('auto.short')}</> : e.rejected_step && <> · {t('hist.at', { step: stepLabel(e.rejected_step) })}</>)}
            </b>
            <span>
              {fmtDateTime(e.at)}
              {e.auto ? <> · {t('auto.by')}</> : e.by && <> · {e.by}</>}
              {!e.from_stage && <> · {t('hist.created')}</>}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

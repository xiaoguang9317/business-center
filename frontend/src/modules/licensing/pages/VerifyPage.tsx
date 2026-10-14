import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Check, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/display'
import { CodeInput, Field, Segmented } from '@/ui/inputs'
import { productsQuery } from '@/modules/licensing/api/products'
import { cn } from '@/core/lib/cn'
import { isCompleteCode } from '@/modules/licensing/lib/code'
import { fmtDate } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import type { VerifyReason, VerifyResult } from '@/modules/licensing/types'
import { reasonLabel, useVerify } from '@/modules/licensing/api/verify'
import { useT, type LicensingKey } from '@/modules/licensing/i18n'

type Mode = 'pair' | 'token'

// The checks run in order; the failing reason marks where the chain broke.
const STEPS: Record<Mode, { labels: LicensingKey[]; failAt: Partial<Record<VerifyReason, number>> }> = {
  pair: {
    labels: ['step.format', 'step.keyLookup', 'step.payloadMatch', 'step.signature', 'step.status'],
    failAt: { malformed: 0, unknown_key: 1, payload_mismatch: 2, unknown_signer: 3, bad_signature: 3, product_mismatch: 4, revoked: 4, expired: 4 },
  },
  token: {
    labels: ['step.tokenFormat', 'step.signature', 'step.keyLookup', 'step.status'],
    failAt: { malformed: 0, unknown_signer: 1, bad_signature: 1, unknown_key: 2, revoked: 3, expired: 3 },
  },
}

export function VerifyPage() {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const t = useT()
  const products = useQuery(productsQuery)
  const verify = useVerify()

  const [mode, setMode] = useState<Mode>(params.get('mode') === 'token' ? 'token' : 'pair')
  const [payload, setPayload] = useState(params.get('payload') ?? '')
  const [key, setKey] = useState(params.get('key') ?? '')
  const [product, setProduct] = useState('')
  const [token, setToken] = useState('')
  const [invalid, setInvalid] = useState({ payload: false, key: false })
  const [result, setResult] = useState<{ mode: Mode; r: VerifyResult } | null>(null)
  const autoRan = useRef(false)

  const run = (m: Mode) => {
    if (m === 'pair') {
      const bad = { payload: !isCompleteCode(payload), key: !isCompleteCode(key) }
      setInvalid(bad)
      if (bad.payload || bad.key) {
        toast(t('verify.needBoth'), 'err')
        return
      }
    } else if (!token.trim()) {
      toast(t('verify.pasteToken'), 'err')
      return
    }
    const req = m === 'pair' ? { payload, license_key: key, product: product || undefined } : { token: token.trim() }
    verify.mutate(req, {
      onSuccess: (r) => setResult({ mode: m, r }),
      onError: (e) => toast(e.message, 'err'),
    })
  }

  // links like /verify?payload=…&key=… run immediately
  useEffect(() => {
    if (autoRan.current) return
    autoRan.current = true
    if (params.get('payload') && params.get('key')) run('pair')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const switchMode = (m: Mode) => {
    setMode(m)
    setResult(null)
    setParams(m === 'token' ? { mode: 'token' } : {}, { replace: true })
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(mode)
  }

  return (
    <>
      <PageHeader title={t('cmd.verify')} subtitle={t('verify.subtitle')} />
      <div className="verify-wrap">
        <div className="flex justify-center">
          <Segmented
            label={t('verify.mode')}
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'pair', label: t('verify.modePair') },
              { value: 'token', label: t('field.activationToken') },
            ]}
          />
        </div>

        <form className="card verify-form" onSubmit={submit} noValidate>
          {mode === 'pair' ? (
            <>
              <Field label={t('field.payload')} htmlFor="v-payload">
                <CodeInput id="v-payload" xl autoFocus value={payload} invalid={invalid.payload} onValueChange={(v) => { setPayload(v); setInvalid((s) => ({ ...s, payload: false })) }} />
              </Field>
              <Field label={t('field.licenseKey')} htmlFor="v-key">
                <CodeInput id="v-key" xl value={key} invalid={invalid.key} onValueChange={(v) => { setKey(v); setInvalid((s) => ({ ...s, key: false })) }} />
              </Field>
              <Field label={t.rich('verify.expectedProduct', { m: (c) => <span className="muted">{c}</span> })} htmlFor="v-product">
                <select id="v-product" className="select" value={product} onChange={(e) => setProduct(e.target.value)}>
                  <option value="">{t('verify.anyProduct')}</option>
                  {products.data?.map((p) => <option key={p.id} value={p.code}>{p.name} ({p.code})</option>)}
                </select>
              </Field>
            </>
          ) : (
            <Field label={t('field.activationToken')} htmlFor="v-tok" hint={t('verify.tokenHint')}>
              <textarea id="v-tok" className="textarea mono text-[12.5px]!" rows={4} autoFocus spellCheck={false} placeholder="eyJ2IjoxLCJsaWQiOi…" value={token} onChange={(e) => setToken(e.target.value)} />
            </Field>
          )}
          <Button type="submit" variant="primary" size="lg" block loading={verify.isPending} loadingText={t('verify.verifying')}>
            <ShieldCheck size={15} /> {t('nav.verify')}
          </Button>
        </form>

        {result && result.mode === mode && <ResultCard mode={result.mode} r={result.r} />}
      </div>
    </>
  )
}

function ResultCard({ mode, r }: { mode: Mode; r: VerifyResult }) {
  const t = useT()
  const { labels, failAt } = STEPS[mode]
  const fail = r.valid ? -1 : (failAt[r.reason] ?? labels.length - 1)
  const tone = r.valid ? 'ok' : r.reason === 'revoked' || r.reason === 'expired' ? 'warn' : 'no'
  const Icon = tone === 'ok' ? Check : tone === 'warn' ? AlertTriangle : X

  const kv: [string, ReactNode][] = []
  if (r.product) kv.push([t('field.product'), r.product])
  if (r.customer) kv.push([t('field.customer'), r.customer])
  if (r.payload) kv.push([t('field.payload'), <span key="v" className="mono">{r.payload}</span>])
  if (r.license_key) kv.push([t('field.licenseKey'), <span key="v" className="mono">{r.license_key}</span>])
  if (r.issued_at) kv.push([t('field.issued'), fmtDate(r.issued_at)])
  if (r.product) kv.push([t('field.expires'), r.expires_at ? fmtDate(r.expires_at) : t('common.never')])
  if (r.features?.length) kv.push([t('field.features'), r.features.map((f) => <span key={f} className="chip mr-1 mt-0.5">{f}</span>)])
  if (r.kid) kv.push([t('field.signingKey'), <span key="v" className="mono">{r.kid}</span>])

  return (
    <Card className={cn('verify-result', tone)}>
      <div className="big"><Icon /></div>
      <div className="body" aria-live="polite">
        <h2>{r.valid ? t('verify.valid') : reasonLabel(r.reason)}</h2>
        <p className="msg">{r.message}</p>
        <div className="verify-steps">
          {labels.map((s, i) => {
            const st = fail === -1 || i < fail ? 'ok' : i === fail ? 'no' : ''
            return (
              <span key={s} className={st}>
                {st === 'ok' && <Check />}
                {st === 'no' && <X />}
                {t(s)}
              </span>
            )
          })}
        </div>
        {kv.length > 0 && (
          <div className="kv">
            {kv.map(([k, v]) => (
              <div key={k}><span>{k}</span><b>{v}</b></div>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}

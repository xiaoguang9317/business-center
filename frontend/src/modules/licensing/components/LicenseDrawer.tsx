import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Ban, Check, Copy, ShieldCheck, Undo2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/ui/Button'
import { CodeBox, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { StatusPill } from '@/modules/licensing/components/StatusPill'
import { Drawer, Modal } from '@/ui/Overlay'
import { reasonLabel, useVerify } from '@/modules/licensing/api/verify'
import { useT } from '@/modules/licensing/i18n'
import { cn } from '@/core/lib/cn'
import { fmtDateTime } from '@/core/lib/format'
import { useCopy, useToast } from '@/core/toast/useToast'
import type { License, VerifyResult } from '@/modules/licensing/types'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'
import { licenseQuery, useSetLicenseStatus } from '@/modules/licensing/api/licenses'

export function LicenseDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: l, error } = useQuery(licenseQuery(id))
  const t = useT()
  return (
    <Drawer onClose={onClose} label={t('drawer.label')}>
      {error ? (
        <div className="drawer-body">
          <EmptyState icon={AlertTriangle} title={t('drawer.loadError')}>{error.message}</EmptyState>
        </div>
      ) : !l ? (
        <div className="drawer-body">
          <Skeleton className="h-[70px]!" />
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} />)}
        </div>
      ) : (
        <Details l={l} onClose={onClose} />
      )}
    </Drawer>
  )
}

function Details({ l, onClose }: { l: License; onClose: () => void }) {
  const toast = useToast()
  const copy = useCopy()
  const setStatus = useSetLicenseStatus()
  const verify = useVerify()
  const [check, setCheck] = useState<VerifyResult | null>(null)
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const can = useCan()
  const t = useT()

  const claims = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(l.claims), null, 2)
    } catch {
      return l.claims
    }
  }, [l.claims])

  const runVerify = () =>
    verify.mutate(
      { payload: l.payload, license_key: l.license_key },
      { onSuccess: setCheck, onError: (e) => toast(e.message, 'err') },
    )

  return (
    <>
      <div className="drawer-head">
        <div>
          <div className="text-xs text-muted">
            {l.product_name} · <span className="mono">{l.product_code}</span>
          </div>
          <h3 className="mt-0.5 text-[17px]">{l.customer_name || t('drawer.label')}</h3>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill state={l.state} />
          <Button variant="ghost" icon aria-label={t('common.close')} onClick={onClose}><X size={18} /></Button>
        </div>
      </div>

      <div className="drawer-body">
        <div className="big-key">
          <div>
            <div className="lbl">{t('field.licenseKey')}</div>
            <div className="key selectable">{l.license_key}</div>
          </div>
          <CopyButton text={l.license_key} label={t('field.licenseKey')} variant="default">{t('common.copy')}</CopyButton>
        </div>

        <div>
          <div className="section-title">{t('drawer.details')}</div>
          <dl className="dl">
            <dt>{t('field.payload')}</dt>
            <dd><span className="mono">{l.payload}</span> <CopyButton text={l.payload} label={t('field.payload')} /></dd>
            <dt>{t('field.customer')}</dt>
            <dd>
              {l.customer_name || '—'}
              {l.customer_email && <div className="muted">{l.customer_email}</div>}
            </dd>
            <dt>{t('field.issued')}</dt>
            <dd>{fmtDateTime(l.issued_at)}</dd>
            <dt>{t('field.expires')}</dt>
            <dd>{l.expires_at ? fmtDateTime(l.expires_at) : t('drawer.perpetual')}</dd>
            {l.revoked_at && <><dt>{t('field.revoked')}</dt><dd>{fmtDateTime(l.revoked_at)}</dd></>}
            <dt>{t('field.features')}</dt>
            <dd>
              {l.features.length ? (
                <div className="flex flex-wrap gap-1.5">{l.features.map((f) => <span key={f} className="chip">{f}</span>)}</div>
              ) : (
                <span className="muted">—</span>
              )}
            </dd>
            {l.notes && <><dt>{t('field.notes')}</dt><dd className="whitespace-pre-wrap">{l.notes}</dd></>}
            <dt>{t('field.signingKey')}</dt>
            <dd className="mono">{l.kid}</dd>
            <dt>{t('drawer.licenseId')}</dt>
            <dd className="mono text-xs">{l.id}</dd>
          </dl>
        </div>

        {check && (
          <div className={cn('inline-verify fade-in', check.valid ? 'ok' : 'no')}>
            {check.valid ? <Check size={18} /> : <X size={18} />}
            <div><b>{reasonLabel(check.valid ? 'valid' : check.reason)}</b> — {check.message}</div>
          </div>
        )}

        <div>
          <div className="section-title">
            {t('field.activationToken')} <CopyButton text={l.activation_token} label={t('field.activationToken')}>{t('common.copy')}</CopyButton>
          </div>
          <div className="codebox wrap max-h-[120px] overflow-auto">{l.activation_token}</div>
          <p className="mt-1.5 text-xs text-muted">{t('drawer.tokenHint')}</p>
        </div>
        <div>
          <div className="section-title">{t('drawer.signedClaims')}</div>
          <CodeBox text={claims} label={t('drawer.claims')} />
        </div>
        <div>
          <div className="section-title">{t('drawer.signature')}</div>
          <CodeBox text={l.signature} label={t('drawer.signatureLabel')} wrap />
        </div>
      </div>

      <div className="drawer-foot">
        {!can(P.LicensesRevoke) ? (
          <span />
        ) : l.status === 'revoked' ? (
          <Button
            loading={setStatus.isPending}
            onClick={() =>
              setStatus.mutate(
                { id: l.id, action: 'restore' },
                { onSuccess: () => toast(t('drawer.restored')), onError: (e) => toast(e.message, 'err') },
              )
            }
          >
            <Undo2 size={15} /> {t('drawer.restore')}
          </Button>
        ) : (
          <Button variant="danger" onClick={() => setConfirmRevoke(true)}><Ban size={15} /> {t('drawer.revoke')}</Button>
        )}
        <div className="flex gap-2">
          <Button onClick={() => copy(t('copy.pairText', { payload: l.payload, key: l.license_key }), t('copy.pairLabel'))}>
            <Copy size={15} /> {t('drawer.copyPair')}
          </Button>
          <Button variant="primary" loading={verify.isPending} onClick={runVerify}><ShieldCheck size={15} /> {t('drawer.verifyNow')}</Button>
        </div>
      </div>

      {confirmRevoke && (
        <Modal
          title={t('drawer.revokeTitle')}
          description={t.rich('drawer.revokeDesc', { k: (c) => <span className="mono">{c}</span> }, { key: l.license_key })}
          confirmLabel={t('drawer.revokeConfirm')}
          danger
          onClose={() => setConfirmRevoke(false)}
          onConfirm={async () => {
            await setStatus.mutateAsync({ id: l.id, action: 'revoke' })
            setCheck(null)
            toast(t('drawer.revokedToast'))
          }}
        />
      )}
    </>
  )
}

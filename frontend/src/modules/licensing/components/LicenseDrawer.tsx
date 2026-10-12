import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Ban, Check, Copy, ShieldCheck, Undo2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/ui/Button'
import { CodeBox, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { StatusPill } from '@/modules/licensing/components/StatusPill'
import { Drawer, Modal } from '@/ui/Overlay'
import { REASON_LABELS, useVerify } from '@/modules/licensing/api/verify'
import { cn } from '@/core/lib/cn'
import { fmtDateTime } from '@/core/lib/format'
import { useCopy, useToast } from '@/core/toast/useToast'
import type { License, VerifyResult } from '@/modules/licensing/types'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'
import { licenseQuery, useSetLicenseStatus } from '@/modules/licensing/api/licenses'

export function LicenseDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: l, error } = useQuery(licenseQuery(id))
  return (
    <Drawer onClose={onClose} label="License details">
      {error ? (
        <div className="drawer-body">
          <EmptyState icon={AlertTriangle} title="Could not load license">{error.message}</EmptyState>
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
          <h3 className="mt-0.5 text-[17px]">{l.customer_name || 'License details'}</h3>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill state={l.state} />
          <Button variant="ghost" icon aria-label="Close" onClick={onClose}><X size={18} /></Button>
        </div>
      </div>

      <div className="drawer-body">
        <div className="big-key">
          <div>
            <div className="lbl">License key</div>
            <div className="key">{l.license_key}</div>
          </div>
          <CopyButton text={l.license_key} label="License key" variant="default">Copy</CopyButton>
        </div>

        <div>
          <div className="section-title">Details</div>
          <dl className="dl">
            <dt>Payload</dt>
            <dd><span className="mono">{l.payload}</span> <CopyButton text={l.payload} label="Payload" /></dd>
            <dt>Customer</dt>
            <dd>
              {l.customer_name || '—'}
              {l.customer_email && <div className="muted">{l.customer_email}</div>}
            </dd>
            <dt>Issued</dt>
            <dd>{fmtDateTime(l.issued_at)}</dd>
            <dt>Expires</dt>
            <dd>{l.expires_at ? fmtDateTime(l.expires_at) : 'Never (perpetual)'}</dd>
            {l.revoked_at && <><dt>Revoked</dt><dd>{fmtDateTime(l.revoked_at)}</dd></>}
            <dt>Features</dt>
            <dd>
              {l.features.length ? (
                <div className="flex flex-wrap gap-1.5">{l.features.map((f) => <span key={f} className="chip">{f}</span>)}</div>
              ) : (
                <span className="muted">—</span>
              )}
            </dd>
            {l.notes && <><dt>Notes</dt><dd className="whitespace-pre-wrap">{l.notes}</dd></>}
            <dt>Signing key</dt>
            <dd className="mono">{l.kid}</dd>
            <dt>License ID</dt>
            <dd className="mono text-xs">{l.id}</dd>
          </dl>
        </div>

        {check && (
          <div className={cn('inline-verify fade-in', check.valid ? 'ok' : 'no')}>
            {check.valid ? <Check size={18} /> : <X size={18} />}
            <div><b>{check.valid ? 'Valid' : REASON_LABELS[check.reason]}</b> — {check.message}</div>
          </div>
        )}

        <div>
          <div className="section-title">
            Activation token <CopyButton text={l.activation_token} label="Activation token">Copy</CopyButton>
          </div>
          <div className="codebox wrap max-h-[120px] overflow-auto">{l.activation_token}</div>
          <p className="mt-1.5 text-xs text-muted">Ship this to the client for offline checks — it verifies with the public key alone.</p>
        </div>
        <div>
          <div className="section-title">Signed claims</div>
          <CodeBox text={claims} label="Claims" />
        </div>
        <div>
          <div className="section-title">Ed25519 signature</div>
          <CodeBox text={l.signature} label="Signature" wrap />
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
                { onSuccess: () => toast('License restored'), onError: (e) => toast(e.message, 'err') },
              )
            }
          >
            <Undo2 size={15} /> Restore
          </Button>
        ) : (
          <Button variant="danger" onClick={() => setConfirmRevoke(true)}><Ban size={15} /> Revoke</Button>
        )}
        <div className="flex gap-2">
          <Button onClick={() => copy(`Payload: ${l.payload}\nLicense key: ${l.license_key}`, 'Payload and key')}>
            <Copy size={15} /> Copy pair
          </Button>
          <Button variant="primary" loading={verify.isPending} onClick={runVerify}><ShieldCheck size={15} /> Verify now</Button>
        </div>
      </div>

      {confirmRevoke && (
        <Modal
          title="Revoke this license?"
          description={<><span className="mono">{l.license_key}</span> will immediately fail verification. You can restore it later.</>}
          confirmLabel="Revoke license"
          danger
          onClose={() => setConfirmRevoke(false)}
          onConfirm={async () => {
            await setStatus.mutateAsync({ id: l.id, action: 'revoke' })
            setCheck(null)
            toast('License revoked')
          }}
        />
      )}
    </>
  )
}

import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, KeyRound, ShieldCheck, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { RichTags } from '@/core/i18n/messages'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDateTime } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Card, CardHeader, CodeBox, EmptyState, Skeleton } from '@/ui/display'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { settingsQuery, useDeleteSettings, useSaveSettings } from '@/modules/calls/api'
import { GoogleMark, MicrosoftMark } from '@/modules/calls/components/ProviderMark'
import { useT } from '@/modules/calls/i18n'
import type { Provider, ProviderSettings } from '@/modules/calls/types'

const NAMES: Record<Provider, string> = { google: 'Google', microsoft: 'Microsoft' }

/** Google and Microsoft OAuth apps, saved encrypted in the database (calls.settings). */
export function IntegrationsPage() {
  const t = useT()
  const settings = useQuery(settingsQuery)

  return (
    <>
      <PageHeader title={t('nav.integrations')} subtitle={t('integ.subtitle')} />

      <div className="integ-note">
        <ShieldCheck size={16} />
        <span>
          {t('integ.note')}
          {settings.data?.app_url && <> {t.rich('integ.appUrl', { code: (s) => <code>{s}</code> }, { url: settings.data.app_url })}</>}
        </span>
      </div>

      {settings.error && !settings.data ? (
        <Card><EmptyState icon={AlertTriangle} title={t('integ.loadFailed')}>{settings.error.message}</EmptyState></Card>
      ) : !settings.data ? (
        <div className="flex flex-col gap-4">{[0, 1].map((i) => <div key={i} className="card card-body flex flex-col gap-3"><Skeleton className="w-1/3" /><Skeleton /><Skeleton /></div>)}</div>
      ) : (
        <div className="flex flex-col gap-4">
          {(['google', 'microsoft'] as const).map((p) => (
            // remount after a save/remove so the form starts from the new values
            <ProviderCard key={`${p}-${settings.data[p].source}-${settings.data[p].updated_at ?? ''}`} provider={p} s={settings.data[p]} />
          ))}
        </div>
      )}
    </>
  )
}

function StatusPill({ s }: { s: ProviderSettings }) {
  const t = useT()
  if (s.source === 'database') return <span className="pill valid">{t('integ.src.database')}</span>
  if (s.source === 'env') return <span className="pill src-env">{t('integ.src.env')}</span>
  return <span className="pill disabled">{t('integ.src.none')}</span>
}

function ProviderCard({ provider, s }: { provider: Provider; s: ProviderSettings }) {
  const t = useT()
  const toast = useToast()
  const save = useSaveSettings()
  const [clientId, setClientId] = useState(s.client_id)
  const [secret, setSecret] = useState('')
  const [tenant, setTenant] = useState(s.tenant || 'common')
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const ms = provider === 'microsoft'
  const name = NAMES[provider]
  const tags = setupTags(ms ? 'https://entra.microsoft.com/' : 'https://console.cloud.google.com/')
  const steps = ms ? (['msetup.1', 'msetup.2', 'msetup.3', 'msetup.4', 'msetup.5', 'msetup.6'] as const) : (['gsetup.1', 'gsetup.2', 'gsetup.3', 'gsetup.4', 'gsetup.5', 'gsetup.6'] as const)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!clientId.trim()) return setError(t('integ.err.clientId'))
    // a secret value ("Tlw8Q~…") pasted as the ID makes Microsoft answer unauthorized_client
    if (ms && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId.trim())) return setError(t('integ.err.msClientId'))
    if (!secret.trim() && !s.secret_hint) return setError(t('integ.err.secret'))
    save.mutate(
      { provider, client_id: clientId.trim(), client_secret: secret.trim(), ...(ms ? { tenant: tenant.trim() || 'common' } : {}) },
      {
        onSuccess: () => toast(t('integ.saved', { provider: name })),
        onError: (err) => setError(err.message),
      },
    )
  }

  return (
    <Card>
      <CardHeader
        title={<span className="inline-flex items-center gap-2">{ms ? <MicrosoftMark /> : <GoogleMark />} {ms ? t('integ.msTitle') : t('integ.googleTitle')}</span>}
        subtitle={ms ? t('integ.msSub') : t('integ.googleSub')}
        action={<StatusPill s={s} />}
      />
      <div className="card-body grid gap-8 lg:grid-cols-2">
        <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
          <p className="text-[13px] text-muted">
            {s.source === 'database' && s.updated_at
              ? t('integ.lastSaved', { by: s.updated_by || '—', date: fmtDateTime(s.updated_at) })
              : s.source === 'env'
                ? t('integ.envNow')
                : t('integ.noneNow', { provider: name })}
          </p>

          <div>
            <div className="section-title">{t('common.redirectUri')}</div>
            <CodeBox text={s.redirect_url} label={t('common.redirectUri')} wrap />
            <p className="mt-1.5 text-[12px] text-muted">{ms ? t('integ.redirectHintMs') : t('integ.redirectHintGoogle')}</p>
          </div>

          <Field label={ms ? t('integ.msClientId') : t('integ.clientId')} htmlFor={`${provider}-cid`}>
            <input
              id={`${provider}-cid`}
              className="input mono"
              autoComplete="off"
              spellCheck={false}
              maxLength={300}
              placeholder={ms ? '00000000-0000-0000-0000-000000000000' : '1234567890-abc.apps.googleusercontent.com'}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            />
          </Field>
          <Field
            label={t('integ.secret')}
            htmlFor={`${provider}-secret`}
            hint={s.secret_hint ? t('integ.secretKeepHint') : ms ? t('integ.secretHintMs') : undefined}
          >
            <input
              id={`${provider}-secret`}
              className="input mono"
              type="password"
              autoComplete="new-password"
              maxLength={500}
              placeholder={s.secret_hint ? t('integ.secretSaved', { hint: s.secret_hint }) : t('integ.secretPh')}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          </Field>
          {ms && (
            <Field label={t('integ.tenant')} htmlFor="ms-tenant" hint={t('integ.tenantHint')}>
              <input id="ms-tenant" className="input mono" autoComplete="off" spellCheck={false} maxLength={100} placeholder="common" value={tenant} onChange={(e) => setTenant(e.target.value)} />
            </Field>
          )}
          {s.enabled && <p className="text-[12.5px] text-muted">{t('integ.switchWarn')}</p>}
          {error && <p className="text-[13px] text-bad" role="alert">{error}</p>}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" loading={save.isPending}><KeyRound size={15} /> {t('integ.save')}</Button>
            {s.source === 'database' && (
              <Button variant="ghost" className="text-bad!" onClick={() => setRemoving(true)}><Trash2 size={15} /> {t('integ.remove')}</Button>
            )}
          </div>
        </form>

        <div>
          <div className="section-title">{t('integ.howTo')}</div>
          <ol className="setup-steps">
            {steps.map((k) => <li key={k}>{t.rich(k, tags)}</li>)}
          </ol>
        </div>
      </div>
      {removing && <RemoveSettings provider={provider} onClose={() => setRemoving(false)} />}
    </Card>
  )
}

function RemoveSettings({ provider, onClose }: { provider: Provider; onClose: () => void }) {
  const t = useT()
  const del = useDeleteSettings()
  const toast = useToast()
  const name = NAMES[provider]
  return (
    <Modal
      title={t('integ.removeTitle', { provider: name })}
      description={t('integ.removeDesc', { provider: name })}
      confirmLabel={t('integ.remove')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(provider)
        toast(t('integ.removed', { provider: name }))
      }}
    />
  )
}

/** Markup used by the setup instructions: <b>, <code> and an external <a> link. */
function setupTags(href: string): RichTags {
  return {
    b: (s) => <b>{s}</b>,
    code: (s) => <code>{s}</code>,
    a: (s) => <a href={href} target="_blank" rel="noreferrer">{s}</a>,
  }
}

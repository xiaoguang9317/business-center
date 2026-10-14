import { ChevronRight, Info } from 'lucide-react'
import { useId, useState } from 'react'
import { cn } from '@/core/lib/cn'
import { Spinner } from '@/ui/Button'
import { Field } from '@/ui/inputs'
import { useT } from '@/modules/calls/i18n'
import { IMAP_PRESETS, type ImapFormValue, type ImapPresetId } from '@/modules/calls/lib/imap'
import type { ImapSecurity } from '@/modules/calls/types'

/**
 * Fields for an IMAP mailbox (no <form> of its own, so it can sit inside a
 * Modal or a page form). The preset fills server, port and security; those
 * stay under "Advanced" unless the preset is Custom.
 */
export function ImapForm({ value, onChange, withName, busy }: {
  value: ImapFormValue
  onChange: (v: ImapFormValue) => void
  /** Show the "name" field (manager form; the invite page already knows it). */
  withName?: boolean
  /** The server is testing the login. */
  busy?: boolean
}) {
  const t = useT()
  const id = useId()
  const [advanced, setAdvanced] = useState(false)
  const set = <K extends keyof ImapFormValue>(k: K, v: ImapFormValue[K]) => onChange({ ...value, [k]: v })
  const preset = IMAP_PRESETS.find((p) => p.id === value.preset) ?? IMAP_PRESETS[IMAP_PRESETS.length - 1]
  const custom = preset.id === 'custom'
  const showServer = custom || advanced

  const pickPreset = (pid: ImapPresetId) => {
    const p = IMAP_PRESETS.find((x) => x.id === pid)!
    onChange({ ...value, preset: pid, host: p.id === 'custom' ? '' : p.host, port: '993', security: 'tls' })
  }

  return (
    <fieldset className="imap-form" disabled={busy}>
      {withName && (
        <Field label={t('common.name')} htmlFor={`${id}-name`} hint={t('imap.nameHint')}>
          <input id={`${id}-name`} className="input" maxLength={120} placeholder={t('invite.namePh')} value={value.person_name} onChange={(e) => set('person_name', e.target.value)} />
        </Field>
      )}

      <Field label={t('imap.service')} htmlFor={`${id}-preset`}>
        <select id={`${id}-preset`} className="select" value={value.preset} onChange={(e) => pickPreset(e.target.value as ImapPresetId)}>
          {IMAP_PRESETS.map((p) => <option key={p.id} value={p.id}>{t(`imap.preset.${p.id}`)}</option>)}
        </select>
      </Field>
      <div className="imap-hint">
        <Info size={15} />
        <span>{t(`imap.hint.${preset.hint}`)}</span>
      </div>

      <Field label={t('common.email')} htmlFor={`${id}-email`}>
        <input id={`${id}-email`} className="input" type="email" autoComplete="off" maxLength={200} placeholder={t('imap.emailPh')} value={value.email} onChange={(e) => set('email', e.target.value)} />
      </Field>
      <Field label={t('imap.username')} htmlFor={`${id}-user`} hint={t('imap.usernameHint')}>
        <input
          id={`${id}-user`}
          className="input"
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          placeholder={value.email.trim() || t('imap.usernamePh')}
          value={value.username}
          onChange={(e) => set('username', e.target.value)}
        />
      </Field>
      <Field label={t('imap.password')} htmlFor={`${id}-pw`} hint={t('imap.passwordHint')}>
        <input id={`${id}-pw`} className="input" type="password" autoComplete="new-password" maxLength={500} value={value.password} onChange={(e) => set('password', e.target.value)} />
      </Field>

      {!custom && (
        <button type="button" className={cn('imap-adv', advanced && 'open')} aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
          <ChevronRight size={14} /> {t('imap.advanced')}
          {!advanced && <span className="muted">{value.host}:{value.port}</span>}
        </button>
      )}
      {showServer && (
        <div className="imap-server">
          <Field label={t('imap.host')} htmlFor={`${id}-host`}>
            <input id={`${id}-host`} className="input" spellCheck={false} maxLength={253} placeholder="imap.example.com" value={value.host} onChange={(e) => set('host', e.target.value)} />
          </Field>
          <Field label={t('imap.port')} htmlFor={`${id}-port`}>
            <input id={`${id}-port`} className="input" inputMode="numeric" maxLength={5} value={value.port} onChange={(e) => set('port', e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label={t('imap.security')} htmlFor={`${id}-sec`}>
            <select
              id={`${id}-sec`}
              className="select"
              value={value.security}
              onChange={(e) => {
                const security = e.target.value as ImapSecurity
                // follow the usual port unless a custom one was typed
                const port = value.port === '993' || value.port === '143' || !value.port ? (security === 'tls' ? '993' : '143') : value.port
                onChange({ ...value, security, port })
              }}
            >
              <option value="tls">SSL/TLS</option>
              <option value="starttls">STARTTLS</option>
            </select>
          </Field>
        </div>
      )}

      <p className="text-[12.5px] text-muted">{t('imap.outlookNote')}</p>
      {busy && (
        <div className="imap-hint">
          <Spinner />
          <span>{t('imap.testing')}</span>
        </div>
      )}
    </fieldset>
  )
}

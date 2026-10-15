import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Download, KeyRound, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react'
import { useMemo, useState } from 'react'
import { encode } from 'uqr'
import { APP_NAME } from '@/app/config'
import { ApiError } from '@/core/api/client'
import { useAuth } from '@/core/auth/useAuth'
import { cn } from '@/core/lib/cn'
import { fmtDateTime } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Card, CardHeader, CopyButton } from '@/ui/display'
import { Field, OtpInput, RecoveryCodeInput } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import {
  twoFactorQuery,
  useNewRecoveryCodes,
  useTwoFactorDisable,
  useTwoFactorEnable,
  useTwoFactorSetup,
  type TwoFactorSetup,
} from '@/modules/identity/api/twoFactor'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'
import { useT } from '@/modules/identity/i18n'

/** Warn about recovery codes running out at this many or fewer. */
const LOW_CODES = 3

type Dialog = 'setup' | 'codes' | 'off'

/** Account card: authenticator-app two-factor authentication (status, setup, recovery codes, turn off). */
export function TwoFactorCard() {
  const { user } = useAuth()
  const t = useT()
  const on = !!user?.two_factor
  const status = useQuery({ ...twoFactorQuery, enabled: on })
  // kept outside the on/off branches: the setup dialog must survive 2FA turning on
  const [dialog, setDialog] = useState<Dialog | null>(null)
  if (!user) return null

  const left = on ? status.data?.recovery_codes_left : undefined
  const low = left !== undefined && left <= LOW_CODES

  return (
    <Card>
      <CardHeader
        title={t('tfa.title')}
        subtitle={t('tfa.subtitle')}
        action={
          <span className={cn('pill', on ? 'active' : 'disabled')}>
            {on ? <ShieldCheck /> : <ShieldOff />}
            {on ? t('tfa.on') : t('tfa.off')}
          </span>
        }
      />
      <div className="card-body flex flex-col gap-4">
        <p className="text-[13px] text-text-2">{on ? t('tfa.explainOn') : t('tfa.explain')}</p>
        {left !== undefined && (
          <div className={cn('flex items-center gap-2 text-[13px]', low ? 'font-medium text-warn' : 'text-text-2')}>
            <KeyRound size={15} className={low ? undefined : 'text-muted'} />
            {t('tfa.codesLeft', { count: left })}
          </div>
        )}
        {low && (
          <div className={cn('tfa-note', left === 0 ? 'bad' : 'warn')} role="status">
            <AlertTriangle size={15} />
            <span>{left === 0 ? t('tfa.codesNone') : t('tfa.codesLow')}</span>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {on ? (
            <>
              <Button className="text-bad" onClick={() => setDialog('off')}>
                <ShieldOff size={15} /> {t('tfa.turnOff')}
              </Button>
              <Button variant={low ? 'primary' : 'default'} onClick={() => setDialog('codes')}>
                <RefreshCw size={15} /> {t('tfa.newCodes')}
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={() => setDialog('setup')}>
              <ShieldCheck size={15} /> {t('tfa.setup')}
            </Button>
          )}
        </div>
      </div>

      {dialog === 'setup' && <SetupDialog onClose={() => setDialog(null)} />}
      {dialog === 'codes' && <NewCodesDialog onClose={() => setDialog(null)} />}
      {dialog === 'off' && <TurnOffDialog onClose={() => setDialog(null)} />}
    </Card>
  )
}

/** Three steps: confirm password → scan QR + enter a code → save the recovery codes. */
function SetupDialog({ onClose }: { onClose: () => void }) {
  const { setSession } = useAuth()
  const t = useT()
  const toast = useToast()
  const setup = useTwoFactorSetup()
  const enable = useTwoFactorEnable()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [password, setPassword] = useState('')
  const [secret, setSecret] = useState<TwoFactorSetup | null>(null)
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState<string[]>([])

  const confirm = async () => {
    if (step === 1) {
      if (!password) throw new Error(t('account.currentMissing'))
      setSecret(await setup.mutateAsync(password))
      setPassword('')
      setStep(2)
      return false
    }
    if (step === 2) {
      if (code.length !== 6) throw new Error(t('tfa.setup.codeMissing'))
      try {
        const res = await enable.mutateAsync(code)
        // other sessions were signed out and this one replaced: keep the new token
        setSession(res)
        setCodes(res.recovery_codes)
        setStep(3)
        toast(t('tfa.setup.done'))
      } catch (err) {
        setCode('')
        // the pending secret is gone or unreadable: start over from the password
        if (err instanceof ApiError && err.serverMessage?.startsWith('start the setup')) {
          setSecret(null)
          setStep(1)
        }
        throw err
      }
      return false
    }
  }

  return (
    <Modal
      title={step === 3 ? t('tfa.codes.title') : t('tfa.setup.title')}
      dismissible={step !== 3}
      description={
        <>
          <span className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-muted">{t('tfa.setup.step', { n: step })}</span>
          {step === 1 ? t('tfa.setup.pwDesc') : step === 2 ? t('tfa.setup.scanDesc') : t('tfa.codes.desc')}
        </>
      }
      confirmLabel={step === 1 ? t('tfa.setup.continue') : step === 2 ? t('tfa.setup.enable') : t('tfa.codes.done')}
      cancelLabel={step === 3 ? null : undefined}
      onClose={onClose}
      onConfirm={confirm}
    >
      {step === 1 && (
        <Field label={t('account.current')} htmlFor="tfa-password">
          <PasswordInput id="tfa-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      )}
      {step === 2 && secret && (
        <>
          <QrCode text={secret.uri} label={t('tfa.setup.qrLabel')} />
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] text-text-2">{t('tfa.setup.manual')}</span>
            <div className="tfa-secret">
              <code aria-label={t('tfa.setup.secret')}>{groupSecret(secret.secret)}</code>
              <CopyButton text={secret.secret} label={t('tfa.setup.secret')} />
            </div>
          </div>
          <Field label={t('tfa.code')} htmlFor="tfa-code" hint={t('tfa.setup.codeHint')}>
            <OtpInput id="tfa-code" autoFocus value={code} onValueChange={setCode} />
          </Field>
        </>
      )}
      {step === 3 && <RecoveryCodes codes={codes} />}
    </Modal>
  )
}

/** Asks for a current code, then shows the replacement recovery codes. */
function NewCodesDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const regen = useNewRecoveryCodes()
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState<string[] | null>(null)

  return (
    <Modal
      title={codes ? t('tfa.codes.title') : t('tfa.regen.title')}
      description={codes ? t('tfa.codes.desc') : t('tfa.regen.desc')}
      confirmLabel={codes ? t('tfa.codes.done') : t('tfa.regen.confirm')}
      cancelLabel={codes ? null : undefined}
      dismissible={!codes}
      onClose={onClose}
      onConfirm={async () => {
        if (codes) return
        if (!code.trim()) throw new Error(t('tfa.codeMissing'))
        try {
          const res = await regen.mutateAsync(code)
          setCodes(res.recovery_codes)
          toast(t('tfa.regen.done'))
        } catch (err) {
          setCode('')
          throw err
        }
        return false
      }}
    >
      {codes ? (
        <RecoveryCodes codes={codes} />
      ) : (
        <CodeField id="regen-code" value={code} onChange={setCode} />
      )}
    </Modal>
  )
}

function TurnOffDialog({ onClose }: { onClose: () => void }) {
  const { setUser } = useAuth()
  const t = useT()
  const toast = useToast()
  const disable = useTwoFactorDisable()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')

  return (
    <Modal
      title={t('tfa.off.title')}
      description={t('tfa.off.desc')}
      confirmLabel={t('tfa.off.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        if (!password) throw new Error(t('account.currentMissing'))
        if (!code.trim()) throw new Error(t('tfa.codeMissing'))
        try {
          setUser(await disable.mutateAsync({ password, code }))
        } catch (err) {
          setCode('')
          throw err
        }
        toast(t('tfa.off.done'))
      }}
    >
      <Field label={t('account.current')} htmlFor="off-password">
        <PasswordInput id="off-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <CodeField id="off-code" value={code} onChange={setCode} />
    </Modal>
  )
}

/** Accepts either a 6-digit authenticator code or a recovery code. */
function CodeField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const t = useT()
  return (
    <Field label={t('tfa.code')} htmlFor={id} hint={t('tfa.codeHint')}>
      <RecoveryCodeInput id={id} placeholder="123456" autoComplete="one-time-code" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

/** The freshly issued recovery codes, with copy / download and a warning to keep them safe. */
function RecoveryCodes({ codes }: { codes: string[] }) {
  const { user } = useAuth()
  const t = useT()
  const download = () => {
    const lines = [
      t('tfa.codes.fileTitle', { app: APP_NAME, user: user?.username ?? '' }),
      t('tfa.codes.fileDate', { date: fmtDateTime(new Date().toISOString()) }),
      '',
      ...codes,
      '',
      t('tfa.codes.fileNote'),
      '',
    ]
    // BOM so Windows Notepad reads the Chinese text as UTF-8
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: 'tianxia-recovery-codes.txt' })
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <>
      <div className="tfa-note warn">
        <AlertTriangle size={15} />
        <span>{t('tfa.codes.warn')}</span>
      </div>
      <ol className="tfa-codes" aria-label={t('tfa.codes.label')}>
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ol>
      <div className="flex flex-wrap justify-end gap-2">
        <CopyButton text={codes.join('\n')} label={t('tfa.codes.label')} variant="default" size="md">
          {t('tfa.codes.copy')}
        </CopyButton>
        <Button onClick={download}>
          <Download size={15} /> {t('tfa.codes.download')}
        </Button>
      </div>
    </>
  )
}

/** QR code drawn from uqr's module matrix as plain SVG (no HTML injection). */
function QrCode({ text, label }: { text: string; label: string }) {
  const { d, size } = useMemo(() => {
    const qr = encode(text, { ecc: 'M', border: 2 })
    let path = ''
    qr.data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) path += `M${x} ${y}h1v1h-1z`
      }),
    )
    return { d: path, size: qr.size }
  }, [text])
  return (
    <div className="tfa-qr">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
        <rect width={size} height={size} fill="#fff" />
        <path d={d} fill="#000" />
      </svg>
    </div>
  )
}

/** "JBSWY3DPEHPK3PXP" → "JBSW Y3DP EHPK 3PXP" for typing it in by hand. */
function groupSecret(secret: string) {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret
}

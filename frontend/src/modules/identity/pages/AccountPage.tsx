import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Check, KeyRound, LogOut, Minus, ShieldCheck, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { Field } from '@/ui/inputs'
import { groupPermissions, permissionsQuery } from '@/modules/identity/api/admin'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'
import { RoleChips } from '@/modules/identity/components/RoleChips'
import { DeviceInfo, SignOutSessionDialog } from '@/modules/identity/components/SessionBits'
import { TwoFactorCard } from '@/modules/identity/components/TwoFactorCard'
import { mySessionsQuery, useRevokeOtherSessions } from '@/modules/identity/api/sessions'
import type { Session } from '@/modules/identity/types'
import { cn } from '@/core/lib/cn'
import { fmtDate, fmtDateTime, relTime } from '@/core/lib/format'
import { passwordProblem } from '@/core/lib/password'
import { useAuth } from '@/core/auth/useAuth'
import { useToast } from '@/core/toast/useToast'
import { useChangePassword, useUpdateProfile } from '@/modules/identity/api/account'
import { localizePermission, useT } from '@/modules/identity/i18n'
import { PhotoPicker } from '@/ui/PhotoPicker'
import { api } from '@/core/api/client'
import type { User } from '@/core/auth/types'

export function AccountPage() {
  const auth = useAuth()
  const t = useT()
  if (auth.status !== 'authenticated') return null
  const user = auth.user

  return (
    <>
      <PageHeader title={t('account.title')} subtitle={t('account.subtitle')} />
      <div className="grid-2">
        <div className="flex min-w-0 flex-col gap-4">
          <ProfileCard key={user.updated_at} />
          <PasswordCard />
          <TwoFactorCard />
          <SessionsCard />
        </div>
        <AccessCard />
      </div>
    </>
  )
}

function ProfileCard() {
  const { user, setUser } = useAuth()
  const t = useT()
  const toast = useToast()
  const update = useUpdateProfile()
  const [name, setName] = useState(user?.name ?? '')
  const [photoBusy, setPhotoBusy] = useState(false)
  if (!user) return null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    update.mutate(
      { name },
      {
        onSuccess: (u) => {
          setUser(u)
          toast(t('account.profileSaved'))
        },
        onError: (err) => toast(err.message, 'err'),
      },
    )
  }

  return (
    <Card>
      <CardHeader title={t('account.profile')} subtitle={t('account.since', { date: fmtDate(user.created_at) })} />
      <form className="card-body flex flex-col gap-4" onSubmit={submit}>
        <div className="flex items-center gap-3.5">
          <div className="min-w-0">
            <div className="text-base font-semibold">{user.username}</div>
            <div className="mt-1"><RoleChips roles={user.roles} /></div>
          </div>
        </div>
        <Field label={t('account.photo')}>
          <PhotoPicker
            name={user.username}
            photoId={user.avatar_id}
            busy={photoBusy}
            onPick={async (file) => {
              setPhotoBusy(true)
              try {
                setUser(await api<User>('/api/auth/avatar', { method: 'PUT', body: file }))
                toast(t('account.photoSaved'))
              } finally {
                setPhotoBusy(false)
              }
            }}
            onRemove={async () => {
              setPhotoBusy(true)
              try {
                setUser(await api<User>('/api/auth/avatar', { method: 'DELETE' }))
                toast(t('account.photoRemoved'))
              } finally {
                setPhotoBusy(false)
              }
            }}
          />
        </Field>
        <Field label={t('field.displayName')} htmlFor="a-name">
          <input id="a-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('account.namePlaceholder')} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={update.isPending} disabled={name.trim() === user.name}>
            <UserRound size={15} /> {t('account.saveProfile')}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function PasswordCard() {
  const { setSession } = useAuth()
  const t = useT()
  const toast = useToast()
  const change = useChangePassword()
  const [f, setF] = useState({ current: '', next: '', confirm: '' })
  const [touched, setTouched] = useState(false)

  const nextErr = passwordProblem(f.next) ?? (f.next && f.next === f.current ? t('account.mustDiffer') : null)
  const confirmErr = f.confirm !== f.next ? t('pw.mismatch') : null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!f.current || nextErr || confirmErr) return
    change.mutate(
      { current_password: f.current, new_password: f.next },
      {
        onSuccess: (res) => {
          setSession(res)
          setF({ current: '', next: '', confirm: '' })
          setTouched(false)
          toast(t('account.pwChanged'))
        },
        onError: (err) => toast(err.message, 'err'),
      },
    )
  }

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))

  return (
    <Card>
      <CardHeader title={t('account.changePw')} subtitle={t('account.changePwSub')} />
      <form className="card-body flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field label={t('account.current')} htmlFor="pw-current" error={touched && !f.current ? t('account.currentMissing') : null}>
          <PasswordInput id="pw-current" autoComplete="current-password" value={f.current} onChange={set('current')} />
        </Field>
        <div className="row-2">
          <Field label={t('account.new')} htmlFor="pw-new" error={touched ? nextErr : null} hint={t('pw.min')}>
            <PasswordInput id="pw-new" autoComplete="new-password" className={cn(touched && nextErr && 'invalid')} value={f.next} onChange={set('next')} />
          </Field>
          <Field label={t('account.confirmNew')} htmlFor="pw-confirm" error={touched ? confirmErr : null}>
            <PasswordInput id="pw-confirm" autoComplete="new-password" className={cn(touched && confirmErr && 'invalid')} value={f.confirm} onChange={set('confirm')} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={change.isPending} loadingText={t('account.updating')}>
            <KeyRound size={15} /> {t('account.updatePw')}
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** Your own sign-in sessions ("devices"), with sign-out. */
function SessionsCard() {
  const t = useT()
  const sessions = useQuery(mySessionsQuery)
  const [signingOut, setSigningOut] = useState<Session | null>(null)
  const [others, setOthers] = useState(false)
  const hasOthers = !!sessions.data?.some((s) => !s.current)

  return (
    <Card>
      <CardHeader
        title={t('account.sessions')}
        subtitle={t('account.sessionsSub')}
        action={
          hasOthers ? (
            <Button size="sm" onClick={() => setOthers(true)}>
              <LogOut size={14} /> {t('account.sessionsOthers')}
            </Button>
          ) : undefined
        }
      />
      <div className="card-body pt-1!">
        {sessions.error && !sessions.data ? (
          <EmptyState icon={AlertTriangle} title={t('sessions.loadError')} action={<Button onClick={() => sessions.refetch()}>{t('common.retry')}</Button>}>{sessions.error.message}</EmptyState>
        ) : !sessions.data ? (
          <div className="flex flex-col gap-3 py-2">{Array.from({ length: 2 }, (_, i) => <Skeleton key={i} />)}</div>
        ) : (
          <ul className="sess-list">
            {sessions.data.map((s) => (
              <li key={s.id}>
                <DeviceInfo
                  ua={s.user_agent}
                  current={s.current}
                  sub={
                    <span title={t('sessions.signedIn', { date: fmtDateTime(s.created_at) })}>
                      {s.ip || '—'} · {t('sessions.lastActive', { time: relTime(s.last_seen_at) })}
                    </span>
                  }
                />
                <Button variant="ghost" size="sm" onClick={() => setSigningOut(s)}>
                  {t('sessions.signOut')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {signingOut && <SignOutSessionDialog session={signingOut} onClose={() => setSigningOut(null)} />}
      {others && <SignOutOthersDialog onClose={() => setOthers(false)} />}
    </Card>
  )
}

function SignOutOthersDialog({ onClose }: { onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const revoke = useRevokeOtherSessions()
  return (
    <Modal
      title={t('account.others.title')}
      description={t('account.others.desc')}
      confirmLabel={t('account.others.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        const n = (await revoke.mutateAsync())?.signed_out ?? 0
        toast(n ? t('account.others.done', { count: n }) : t('account.others.none'))
      }}
    />
  )
}

/** Lists every permission, marking the ones the user's roles grant. */
function AccessCard() {
  const { user } = useAuth()
  const t = useT()
  const catalog = useQuery(permissionsQuery)
  if (!user) return null
  const groups = groupPermissions((catalog.data ?? []).map(localizePermission))

  return (
    <Card className="self-start">
      <CardHeader
        title={t('account.access')}
        subtitle={user.is_admin ? t('account.accessAdmin') : t('account.accessRoles')}
        action={<span className="pill active"><ShieldCheck />{t('account.granted', { count: user.permissions.length })}</span>}
      />
      <div className="card-body">
        {!catalog.data ? (
          <div className="flex flex-col gap-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} />)}</div>
        ) : (
          groups.map(([group, perms]) => (
            <div key={group} className="perm-group">
              <h5>{group}</h5>
              <ul className="access-list">
                {perms.map((p) => {
                  const has = user.permissions.includes(p.key)
                  return (
                    <li key={p.key} className={has ? undefined : 'off'} title={p.description}>
                      {has ? <Check size={16} className="yes" strokeWidth={2.6} /> : <Minus size={16} className="no" />}
                      {p.label}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </Card>
  )
}

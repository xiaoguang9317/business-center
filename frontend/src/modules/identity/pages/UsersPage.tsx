import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Dices, KeyRound, MonitorSmartphone, Pencil, Search, ShieldCheck, ShieldOff, Trash2, UserPlus, Users, UserX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { CheckCard, Field, Switch } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'
import { fmtDate } from '@/core/lib/format'
import { generatePassword, passwordProblem } from '@/core/lib/password'
import { useAuth } from '@/core/auth/useAuth'
import { useToast } from '@/core/toast/useToast'
import type { Role, User } from '@/modules/identity/types'
import { rolesQuery, useCreateUser, useDeleteUser, useResetPassword, useResetTwoFactor, useUpdateUser, usersQuery } from '@/modules/identity/api/admin'
import { RoleChips } from '@/modules/identity/components/RoleChips'
import { SignOutEverywhereDialog } from '@/modules/identity/components/SessionBits'
import { useT } from '@/modules/identity/i18n'
import { roleDescription, roleLabel } from '@/core/i18n/strings'
import { Face } from '@/ui/Face'

type Dialog = { kind: 'edit' | 'password' | 'reset2fa' | 'signout' | 'delete'; user: User }

export function UsersPage() {
  const { user: me } = useAuth()
  const users = useQuery(usersQuery)
  const update = useUpdateUser()
  const toast = useToast()
  const t = useT()
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [creating, setCreating] = useSearchFlag('new')

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!users.data || !needle) return users.data
    return users.data.filter(
      (u) => u.username.includes(needle) || u.name.toLowerCase().includes(needle) || u.roles.some((r) => r.name.toLowerCase().includes(needle) || roleLabel(r.name).toLowerCase().includes(needle)),
    )
  }, [users.data, q])

  const setActive = (u: User, active: boolean) =>
    update.mutate(
      { id: u.id, active },
      {
        onSuccess: () => toast(active ? t('users.enabledToast', { user: u.username }) : t('users.disabledToast', { user: u.username })),
        onError: (e) => toast(e.message, 'err'),
      },
    )

  return (
    <>
      <PageHeader
        title={t('users.title')}
        subtitle={t('users.subtitle')}
        actions={<Button variant="primary" onClick={() => setCreating(true)}><UserPlus size={15} /> {t('users.new')}</Button>}
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input id="search" className="input" type="search" placeholder={t('users.search')} aria-label={t('users.searchLabel')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {users.data && <span className="text-[13px] text-muted">{t('users.count', { count: users.data.length })}</span>}
        </div>

        {users.error && !users.data ? (
          <EmptyState icon={AlertTriangle} title={t('users.loadError')} action={<Button onClick={() => users.refetch()}>{t('common.retry')}</Button>}>{users.error.message}</EmptyState>
        ) : !shown ? (
          <div className="p-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
        ) : !shown.length ? (
          <EmptyState icon={Users} title={t('users.noMatch')}>{t('users.tryOther')}</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr><th>{t('users.col.user')}</th><th>{t('users.col.roles')}</th><th>{t('users.col.status')}</th><th>{t('users.col.created')}</th><th className="text-right!">{t('users.col.actions')}</th></tr>
              </thead>
              <tbody>
                {shown.map((u) => {
                  const self = u.id === me?.id
                  return (
                    <tr key={u.id} className="cursor-default!">
                      <td>
                        <div className="user-cell">
                          <div className="avatar"><Face name={u.username} photoId={u.avatar_id} /></div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2 font-medium">
                              {u.username}
                              {self && <span className="badge-you">{t('users.you')}</span>}
                              {u.two_factor && <span className="badge-2fa" title={t('users.2faTitle')}><ShieldCheck />{t('users.2fa')}</span>}
                            </div>
                            <div className="sub">{u.name || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td><RoleChips roles={u.roles} /></td>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Switch
                            checked={u.active}
                            disabled={self || update.isPending}
                            label={u.active ? t('users.disable', { user: u.username }) : t('users.enable', { user: u.username })}
                            onChange={(v) => setActive(u, v)}
                          />
                          <span className={u.active ? 'text-good text-[13px] font-medium' : 'text-muted text-[13px]'}>{u.active ? t('users.active') : t('users.disabled')}</span>
                        </div>
                      </td>
                      <td className="sub">{fmtDate(u.created_at)}</td>
                      <td>
                        <div className="row-actions">
                          {u.two_factor && !self && (
                            <Button variant="ghost" size="sm" icon title={t('users.reset2fa')} aria-label={t('users.reset2faAria', { user: u.username })} onClick={() => setDialog({ kind: 'reset2fa', user: u })}>
                              <ShieldOff size={15} />
                            </Button>
                          )}
                          <LinkButton variant="ghost" size="sm" icon to={`/admin/sessions?user=${u.id}`} title={t('users.sessions')} aria-label={t('users.sessionsAria', { user: u.username })}>
                            <MonitorSmartphone size={15} />
                          </LinkButton>
                          <Button variant="ghost" size="sm" icon title={t('sessions.signOutAll')} aria-label={t('sessions.signOutAllAria', { user: u.username })} onClick={() => setDialog({ kind: 'signout', user: u })}>
                            <UserX size={15} />
                          </Button>
                          <Button variant="ghost" size="sm" icon title={t('users.editTitle')} aria-label={t('users.editAria', { user: u.username })} onClick={() => setDialog({ kind: 'edit', user: u })}>
                            <Pencil size={15} />
                          </Button>
                          <Button variant="ghost" size="sm" icon disabled={self} title={self ? t('users.resetOwn') : t('users.resetTitle')} aria-label={t('users.resetAria', { user: u.username })} onClick={() => setDialog({ kind: 'password', user: u })}>
                            <KeyRound size={15} />
                          </Button>
                          <Button variant="ghost" size="sm" icon disabled={self} title={self ? t('users.deleteSelf') : t('users.deleteTitle')} aria-label={t('users.deleteAria', { user: u.username })} onClick={() => setDialog({ kind: 'delete', user: u })}>
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && <UserDialog onClose={() => setCreating(false)} />}
      {dialog?.kind === 'edit' && <UserDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'password' && <ResetPasswordDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'reset2fa' && <ResetTwoFactorDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'signout' && <SignOutEverywhereDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && <DeleteUserDialog user={dialog.user} onClose={() => setDialog(null)} />}
    </>
  )
}

/** Create a user, or edit an existing one's name and roles. */
function UserDialog({ user, onClose }: { user?: User; onClose: () => void }) {
  const roles = useQuery(rolesQuery)
  const create = useCreateUser()
  const update = useUpdateUser()
  const toast = useToast()
  const t = useT()
  const { user: me } = useAuth()
  const [username, setUsername] = useState('')
  const [name, setName] = useState(user?.name ?? '')
  const [password, setPassword] = useState(() => (user ? '' : generatePassword()))
  const [roleIds, setRoleIds] = useState<string[] | null>(user ? user.roles.map((r) => r.id) : null)

  // new users default to the built-in "user" role once roles have loaded
  const selected = roleIds ?? roles.data?.filter((r) => r.is_system && !r.is_admin).map((r) => r.id) ?? []
  const toggle = (id: string, on: boolean) => setRoleIds(on ? [...selected, id] : selected.filter((x) => x !== id))

  return (
    <Modal
      title={user ? t('users.dlg.edit', { user: user.username }) : t('users.dlg.new')}
      description={user ? t('users.dlg.editDesc') : t('users.dlg.newDesc')}
      confirmLabel={user ? t('users.dlg.save') : t('users.dlg.create')}
      onClose={onClose}
      onConfirm={async () => {
        if (!selected.length) throw new Error(t('users.dlg.pickRole'))
        if (user) {
          await update.mutateAsync({ id: user.id, name, role_ids: selected })
          toast(t('users.dlg.updated', { user: user.username }))
        } else {
          const pwErr = passwordProblem(password)
          if (pwErr) throw new Error(t('pw.prefixed', { problem: t.locale === 'en' ? pwErr.toLowerCase() : pwErr }))
          const u = await create.mutateAsync({ username: username.trim().toLowerCase(), name, password, role_ids: selected })
          toast(t('users.dlg.created', { user: u.username }))
        }
      }}
    >
      {!user && (
        <Field label={t('field.username')} htmlFor="u-username" hint={t('username.rule')}>
          <input id="u-username" className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={32} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} />
        </Field>
      )}
      <Field label={<>{t('field.displayName')} <span className="muted">{t('common.optional')}</span></>} htmlFor="u-name">
        <input id="u-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {!user && (
        <Field label={t('field.password')} htmlFor="u-password">
          <div className="flex gap-2">
            <div className="flex-1"><PasswordInput id="u-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <Button title={t('pw.generateTitle')} aria-label={t('pw.generate')} icon onClick={() => setPassword(generatePassword())}><Dices size={15} /></Button>
            <CopyButton text={password} label={t('copy.password')} variant="default" size="md" />
          </div>
        </Field>
      )}
      <Field label={t('users.dlg.roles')}>
        {!roles.data ? (
          <Skeleton className="h-12!" />
        ) : (
          <div className="flex max-h-[260px] flex-col gap-2 overflow-y-auto">
            {roles.data.map((r: Role) => {
              const lockOwnAdmin = !!user && user.id === me?.id && r.is_admin
              return (
                <CheckCard
                  key={r.id}
                  checked={selected.includes(r.id)}
                  disabled={lockOwnAdmin}
                  onChange={(on) => toggle(r.id, on)}
                  title={roleLabel(r.name)}
                  description={lockOwnAdmin ? t('users.dlg.ownAdmin') : roleDescription(r.name, r.description) || t('users.dlg.permCount', { count: r.permissions.length })}
                />
              )
            })}
          </div>
        )}
      </Field>
    </Modal>
  )
}

function ResetPasswordDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const reset = useResetPassword()
  const toast = useToast()
  const t = useT()
  const [password, setPassword] = useState(generatePassword)
  return (
    <Modal
      title={t('users.reset.title', { user: user.username })}
      description={t('users.reset.desc')}
      confirmLabel={t('users.reset.confirm')}
      onClose={onClose}
      onConfirm={async () => {
        const err = passwordProblem(password)
        if (err) throw new Error(t('pw.prefixed', { problem: t.locale === 'en' ? err.toLowerCase() : err }))
        await reset.mutateAsync({ id: user.id, password })
        toast(t('users.reset.done', { user: user.username }))
      }}
    >
      <Field label={t('account.new')} htmlFor="rp-password" hint={t('users.reset.hint')}>
        <div className="flex gap-2">
          <div className="flex-1"><PasswordInput id="rp-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <Button aria-label={t('pw.generate')} title={t('pw.generateTitle')} icon onClick={() => setPassword(generatePassword())}><Dices size={15} /></Button>
          <CopyButton text={password} label={t('copy.password')} variant="default" size="md" />
        </div>
      </Field>
    </Modal>
  )
}

function ResetTwoFactorDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const reset = useResetTwoFactor()
  const toast = useToast()
  const t = useT()
  return (
    <Modal
      title={t('users.r2fa.title', { user: user.username })}
      description={t('users.r2fa.desc')}
      confirmLabel={t('users.r2fa.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await reset.mutateAsync(user.id)
        toast(t('users.r2fa.done', { user: user.username }))
      }}
    />
  )
}

function DeleteUserDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const del = useDeleteUser()
  const toast = useToast()
  const t = useT()
  return (
    <Modal
      title={t('users.del.title', { user: user.username })}
      description={t('users.del.desc')}
      confirmLabel={t('users.del.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(user.id)
        toast(t('users.del.done', { user: user.username }))
      }}
    />
  )
}

import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Dices, KeyRound, Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { CheckCard, Field, Switch } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { PasswordInput } from '@/modules/identity/components/PasswordInput'
import { fmtDate, initials } from '@/core/lib/format'
import { generatePassword, passwordProblem } from '@/core/lib/password'
import { useAuth } from '@/core/auth/useAuth'
import { useToast } from '@/core/toast/useToast'
import type { Role, User } from '@/modules/identity/types'
import { rolesQuery, useCreateUser, useDeleteUser, useResetPassword, useUpdateUser, usersQuery } from '@/modules/identity/api/admin'
import { RoleChips } from '@/modules/identity/components/RoleChips'

type Dialog = { kind: 'edit'; user: User } | { kind: 'password'; user: User } | { kind: 'delete'; user: User }

export function UsersPage() {
  const { user: me } = useAuth()
  const users = useQuery(usersQuery)
  const update = useUpdateUser()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [creating, setCreating] = useSearchFlag('new')

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!users.data || !needle) return users.data
    return users.data.filter(
      (u) => u.username.includes(needle) || u.name.toLowerCase().includes(needle) || u.roles.some((r) => r.name.toLowerCase().includes(needle)),
    )
  }, [users.data, q])

  const setActive = (u: User, active: boolean) =>
    update.mutate(
      { id: u.id, active },
      {
        onSuccess: () => toast(active ? `${u.username} enabled` : `${u.username} disabled and signed out`),
        onError: (e) => toast(e.message, 'err'),
      },
    )

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Create accounts, assign roles, and control who can sign in."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><UserPlus size={15} /> New user</Button>}
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input id="search" className="input" type="search" placeholder="Search users or roles…   ( / )" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {users.data && <span className="text-[13px] text-muted">{users.data.length} user{users.data.length === 1 ? '' : 's'}</span>}
        </div>

        {users.error && !users.data ? (
          <EmptyState icon={AlertTriangle} title="Could not load users" action={<Button onClick={() => users.refetch()}>Retry</Button>}>{users.error.message}</EmptyState>
        ) : !shown ? (
          <div className="p-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
        ) : !shown.length ? (
          <EmptyState icon={Users} title="No matching users">Try a different search.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead>
                <tr><th>User</th><th>Roles</th><th>Status</th><th>Created</th><th className="text-right!">Actions</th></tr>
              </thead>
              <tbody>
                {shown.map((u) => {
                  const self = u.id === me?.id
                  return (
                    <tr key={u.id} className="cursor-default!">
                      <td>
                        <div className="user-cell">
                          <div className="avatar">{initials(u.username)}</div>
                          <div>
                            <div className="flex items-center gap-2 font-medium">{u.username} {self && <span className="badge-you">You</span>}</div>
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
                            label={u.active ? `Disable ${u.username}` : `Enable ${u.username}`}
                            onChange={(v) => setActive(u, v)}
                          />
                          <span className={u.active ? 'text-good text-[13px] font-medium' : 'text-muted text-[13px]'}>{u.active ? 'Active' : 'Disabled'}</span>
                        </div>
                      </td>
                      <td className="sub">{fmtDate(u.created_at)}</td>
                      <td>
                        <div className="row-actions">
                          <Button variant="ghost" size="sm" icon title="Edit name & roles" aria-label={`Edit ${u.username}`} onClick={() => setDialog({ kind: 'edit', user: u })}>
                            <Pencil size={15} />
                          </Button>
                          <Button variant="ghost" size="sm" icon disabled={self} title={self ? 'Change your own password in Account' : 'Reset password'} aria-label={`Reset password for ${u.username}`} onClick={() => setDialog({ kind: 'password', user: u })}>
                            <KeyRound size={15} />
                          </Button>
                          <Button variant="ghost" size="sm" icon disabled={self} title={self ? "You can't delete yourself" : 'Delete user'} aria-label={`Delete ${u.username}`} onClick={() => setDialog({ kind: 'delete', user: u })}>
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
      title={user ? `Edit ${user.username}` : 'New user'}
      description={user ? 'Change the display name and roles. Changes apply immediately.' : 'Share the username and password with the person — they can change the password after signing in.'}
      confirmLabel={user ? 'Save changes' : 'Create user'}
      onClose={onClose}
      onConfirm={async () => {
        if (!selected.length) throw new Error('Pick at least one role.')
        if (user) {
          await update.mutateAsync({ id: user.id, name, role_ids: selected })
          toast(`${user.username} updated`)
        } else {
          const pwErr = passwordProblem(password)
          if (pwErr) throw new Error(`Password: ${pwErr.toLowerCase()}.`)
          const u = await create.mutateAsync({ username: username.trim().toLowerCase(), name, password, role_ids: selected })
          toast(`User ${u.username} created`)
        }
      }}
    >
      {!user && (
        <Field label="Username" htmlFor="u-username" hint="3–32 characters: lowercase letters, digits, . _ -">
          <input id="u-username" className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={32} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} />
        </Field>
      )}
      <Field label={<>Display name <span className="muted">(optional)</span></>} htmlFor="u-name">
        <input id="u-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {!user && (
        <Field label="Password" htmlFor="u-password">
          <div className="flex gap-2">
            <div className="flex-1"><PasswordInput id="u-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <Button title="Generate a new password" aria-label="Generate password" icon onClick={() => setPassword(generatePassword())}><Dices size={15} /></Button>
            <CopyButton text={password} label="Password" variant="default" size="md" />
          </div>
        </Field>
      )}
      <Field label="Roles">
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
                  title={r.name}
                  description={lockOwnAdmin ? "You can't remove your own admin role." : r.description || `${r.permissions.length} permissions`}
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
  const [password, setPassword] = useState(generatePassword)
  return (
    <Modal
      title={`Reset password for ${user.username}`}
      description="They will be signed out everywhere and must use the new password."
      confirmLabel="Set password"
      onClose={onClose}
      onConfirm={async () => {
        const err = passwordProblem(password)
        if (err) throw new Error(`Password: ${err.toLowerCase()}.`)
        await reset.mutateAsync({ id: user.id, password })
        toast(`Password for ${user.username} reset`)
      }}
    >
      <Field label="New password" htmlFor="rp-password" hint="Copy it now and share it securely.">
        <div className="flex gap-2">
          <div className="flex-1"><PasswordInput id="rp-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <Button aria-label="Generate password" title="Generate a new password" icon onClick={() => setPassword(generatePassword())}><Dices size={15} /></Button>
          <CopyButton text={password} label="Password" variant="default" size="md" />
        </div>
      </Field>
    </Modal>
  )
}

function DeleteUserDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const del = useDeleteUser()
  const toast = useToast()
  return (
    <Modal
      title={`Delete ${user.username}?`}
      description="The account is removed permanently and signed out. Licenses they issued are kept."
      confirmLabel="Delete user"
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(user.id)
        toast(`${user.username} deleted`)
      }}
    />
  )
}

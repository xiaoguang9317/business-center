import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Crown, Lock, Pencil, Plus, ShieldHalf, Trash2, Users, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { CheckCard, Field } from '@/ui/inputs'
import { Drawer, Modal } from '@/ui/Overlay'
import { cn } from '@/core/lib/cn'
import { useToast } from '@/core/toast/useToast'
import type { Permission, Role } from '@/modules/identity/types'
import { groupPermissions, permissionsQuery, rolesQuery, useDeleteRole, useSaveRole } from '@/modules/identity/api/admin'

export function RolesPage() {
  const roles = useQuery(rolesQuery)
  const catalog = useQuery(permissionsQuery)
  const [editing, setEditing] = useState<Role | null>(null)
  const [creating, setCreating] = useSearchFlag('new')
  const [deleting, setDeleting] = useState<Role | null>(null)
  const label = (key: string) => catalog.data?.find((p) => p.key === key)?.label ?? key

  return (
    <>
      <PageHeader
        title="Roles"
        subtitle="A role is a named set of permissions. Users get the combined permissions of all their roles."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus size={15} /> New role</Button>}
      />

      {roles.error && !roles.data ? (
        <Card><EmptyState icon={AlertTriangle} title="Could not load roles" action={<Button onClick={() => roles.refetch()}>Retry</Button>}>{roles.error.message}</EmptyState></Card>
      ) : !roles.data ? (
        <div className="roles">{Array.from({ length: 3 }, (_, i) => <div key={i} className="card role-card"><Skeleton className="w-1/2" /><Skeleton /><Skeleton className="w-2/3" /></div>)}</div>
      ) : (
        <div className="roles">
          {roles.data.map((r) => (
            <article key={r.id} className={cn('card role-card', r.is_admin && 'admin')}>
              <div className="head">
                <span className="ico">{r.is_admin ? <Crown size={19} /> : <ShieldHalf size={19} />}</span>
                <div className="min-w-0 flex-1">
                  <h3>
                    {r.name}
                    {r.is_system && <span className="role-chip" title="Built-in role"><Lock />built-in</span>}
                  </h3>
                  <p className="desc">{r.description || <span className="muted">No description</span>}</p>
                </div>
              </div>
              <div className="perms">
                {r.is_admin ? (
                  <span className="role-chip admin">All permissions</span>
                ) : r.permissions.length ? (
                  r.permissions.map((p) => <span key={p} className="role-chip">{label(p)}</span>)
                ) : (
                  <span className="muted text-[12.5px]">No permissions</span>
                )}
              </div>
              <div className="foot">
                <Users size={14} /> {r.user_count} user{r.user_count === 1 ? '' : 's'}
                <span className="flex-1" />
                {r.is_admin ? (
                  <span className="text-[12px]">Can&apos;t be edited</span>
                ) : (
                  <>
                    <Button size="sm" onClick={() => setEditing(r)}><Pencil size={14} /> Edit</Button>
                    {!r.is_system && (
                      <Button size="sm" variant="ghost" icon aria-label={`Delete ${r.name}`} title="Delete role" onClick={() => setDeleting(r)}>
                        <Trash2 size={15} />
                      </Button>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
          <button type="button" className="card product add" onClick={() => setCreating(true)}>
            <span className="plus"><Plus /></span>
            <b>Create a role</b>
            <span className="muted text-[13px]">e.g. Support, Sales, Auditor</span>
          </button>
        </div>
      )}

      {(editing || creating) && catalog.data && (
        <RoleEditor
          key={editing?.id ?? 'new'}
          role={editing ?? undefined}
          catalog={catalog.data}
          onClose={() => {
            setEditing(null)
            setCreating(false)
          }}
        />
      )}
      {deleting && <DeleteRoleDialog role={deleting} onClose={() => setDeleting(null)} />}
    </>
  )
}

function RoleEditor({ role, catalog, onClose }: { role?: Role; catalog: Permission[]; onClose: () => void }) {
  const save = useSaveRole()
  const toast = useToast()
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [perms, setPerms] = useState<string[]>(role?.permissions ?? [])
  const [error, setError] = useState<string | null>(null)

  const toggle = (key: string, on: boolean) => setPerms((p) => (on ? [...p, key] : p.filter((k) => k !== key)))
  const groups = groupPermissions(catalog)

  const submit = () => {
    setError(null)
    save.mutate(
      { id: role?.id, name: name.trim(), description: description.trim(), permissions: perms },
      {
        onSuccess: (r) => {
          toast(role ? `Role “${r.name}” saved` : `Role “${r.name}” created`)
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Drawer onClose={onClose} label={role ? `Edit role ${role.name}` : 'New role'}>
      <div className="drawer-head">
        <div>
          <div className="text-xs text-muted">{role?.is_system ? 'Built-in role' : role ? 'Custom role' : 'New role'}</div>
          <h3 className="mt-0.5 text-[17px]">{role ? role.name : 'Create a role'}</h3>
        </div>
        <Button variant="ghost" icon aria-label="Close" onClick={onClose}><X size={18} /></Button>
      </div>
      <div className="drawer-body">
        <Field label="Name" htmlFor="role-name" hint={role?.is_system ? "Built-in roles can't be renamed." : '2–40 characters'}>
          <input id="role-name" className="input" maxLength={40} disabled={role?.is_system} autoFocus={!role} value={name} onChange={(e) => setName(e.target.value)} placeholder="Support" />
        </Field>
        <Field label={<>Description <span className="muted">(optional)</span></>} htmlFor="role-desc">
          <textarea id="role-desc" className="textarea" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this role is for" />
        </Field>
        <div>
          <div className="section-title">
            Permissions
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setPerms(catalog.map((p) => p.key))}>Select all</Button>
              <Button size="sm" variant="ghost" onClick={() => setPerms([])}>Clear</Button>
            </span>
          </div>
          {groups.map(([group, items]) => (
            <div key={group} className="perm-group">
              <h5>{group}</h5>
              <div className="flex flex-col gap-2">
                {items.map((p) => (
                  <CheckCard key={p.key} checked={perms.includes(p.key)} onChange={(on) => toggle(p.key, on)} title={p.label} description={p.description} />
                ))}
              </div>
            </div>
          ))}
        </div>
        {error && <div className="error-box"><AlertTriangle size={15} /><span>{error}</span></div>}
      </div>
      <div className="drawer-foot">
        <span className="self-center text-[13px] text-muted">{perms.length} of {catalog.length} permissions</span>
        <div className="flex gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>{role ? 'Save role' : 'Create role'}</Button>
        </div>
      </div>
    </Drawer>
  )
}

function DeleteRoleDialog({ role, onClose }: { role: Role; onClose: () => void }) {
  const del = useDeleteRole()
  const toast = useToast()
  return (
    <Modal
      title={`Delete role “${role.name}”?`}
      description={
        role.user_count
          ? `${role.user_count} user${role.user_count === 1 ? '' : 's'} will lose the permissions this role grants.`
          : 'No users have this role.'
      }
      confirmLabel="Delete role"
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(role.id)
        toast(`Role “${role.name}” deleted`)
      }}
    />
  )
}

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
import { localizePermission, useT } from '@/modules/identity/i18n'
import { roleDescription, roleLabel } from '@/core/i18n/strings'

export function RolesPage() {
  const roles = useQuery(rolesQuery)
  const catalog = useQuery(permissionsQuery)
  const t = useT()
  const [editing, setEditing] = useState<Role | null>(null)
  const [creating, setCreating] = useSearchFlag('new')
  const [deleting, setDeleting] = useState<Role | null>(null)
  const label = (key: string) => {
    const p = catalog.data?.find((x) => x.key === key)
    return p ? localizePermission(p).label : key
  }

  return (
    <>
      <PageHeader
        title={t('roles.title')}
        subtitle={t('roles.subtitle')}
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus size={15} /> {t('roles.new')}</Button>}
      />

      {roles.error && !roles.data ? (
        <Card><EmptyState icon={AlertTriangle} title={t('roles.loadError')} action={<Button onClick={() => roles.refetch()}>{t('common.retry')}</Button>}>{roles.error.message}</EmptyState></Card>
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
                    {roleLabel(r.name)}
                    {r.is_system && <span className="role-chip" title={t('roles.builtInRole')}><Lock />{t('roles.builtIn')}</span>}
                  </h3>
                  <p className="desc">{roleDescription(r.name, r.description) || <span className="muted">{t('roles.noDesc')}</span>}</p>
                </div>
              </div>
              <div className="perms">
                {r.is_admin ? (
                  <span className="role-chip admin">{t('roles.allPerms')}</span>
                ) : r.permissions.length ? (
                  r.permissions.map((p) => <span key={p} className="role-chip">{label(p)}</span>)
                ) : (
                  <span className="muted text-[12.5px]">{t('roles.noPerms')}</span>
                )}
              </div>
              <div className="foot">
                <Users size={14} /> {t('roles.userCount', { count: r.user_count })}
                <span className="flex-1" />
                {r.is_admin ? (
                  <span className="text-[12px]">{t('roles.locked')}</span>
                ) : (
                  <>
                    <Button size="sm" onClick={() => setEditing(r)}><Pencil size={14} /> {t('roles.edit')}</Button>
                    {!r.is_system && (
                      <Button size="sm" variant="ghost" icon aria-label={t('roles.deleteAria', { role: roleLabel(r.name) })} title={t('roles.deleteTitle')} onClick={() => setDeleting(r)}>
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
            <b>{t('roles.create')}</b>
            <span className="muted text-[13px]">{t('roles.examples')}</span>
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
  const t = useT()
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [perms, setPerms] = useState<string[]>(role?.permissions ?? [])
  const [error, setError] = useState<string | null>(null)

  const toggle = (key: string, on: boolean) => setPerms((p) => (on ? [...p, key] : p.filter((k) => k !== key)))
  const groups = groupPermissions(catalog.map(localizePermission))

  const submit = () => {
    setError(null)
    save.mutate(
      { id: role?.id, name: name.trim(), description: description.trim(), permissions: perms },
      {
        onSuccess: (r) => {
          toast(role ? t('roles.saved', { role: roleLabel(r.name) }) : t('roles.created', { role: r.name }))
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Drawer onClose={onClose} label={role ? t('roles.editAria', { role: roleLabel(role.name) }) : t('roles.new')}>
      <div className="drawer-head">
        <div>
          <div className="text-xs text-muted">{role?.is_system ? t('roles.builtInRole') : role ? t('roles.customRole') : t('roles.new')}</div>
          <h3 className="mt-0.5 text-[17px]">{role ? roleLabel(role.name) : t('roles.create')}</h3>
        </div>
        <Button variant="ghost" icon aria-label={t('common.close')} onClick={onClose}><X size={18} /></Button>
      </div>
      <div className="drawer-body">
        <Field label={t('roles.name')} htmlFor="role-name" hint={role?.is_system ? t('roles.nameFixed') : t('roles.nameRule')}>
          <input id="role-name" className="input" maxLength={40} disabled={role?.is_system} autoFocus={!role} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('roles.namePlaceholder')} />
        </Field>
        <Field label={<>{t('roles.desc')} <span className="muted">{t('common.optional')}</span></>} htmlFor="role-desc">
          <textarea id="role-desc" className="textarea" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('roles.descPlaceholder')} />
        </Field>
        <div>
          <div className="section-title">
            {t('roles.perms')}
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setPerms(catalog.map((p) => p.key))}>{t('roles.selectAll')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setPerms([])}>{t('roles.clear')}</Button>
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
        <span className="self-center text-[13px] text-muted">{t('roles.selected', { n: perms.length, total: catalog.length })}</span>
        <div className="flex gap-2">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>{role ? t('roles.save') : t('roles.createBtn')}</Button>
        </div>
      </div>
    </Drawer>
  )
}

function DeleteRoleDialog({ role, onClose }: { role: Role; onClose: () => void }) {
  const del = useDeleteRole()
  const toast = useToast()
  const t = useT()
  return (
    <Modal
      title={t('roles.del.title', { role: role.name })}
      description={
        role.user_count
          ? t('roles.del.users', { count: role.user_count })
          : t('roles.del.none')
      }
      confirmLabel={t('roles.del.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await del.mutateAsync(role.id)
        toast(t('roles.del.done', { role: role.name }))
      }}
    />
  )
}

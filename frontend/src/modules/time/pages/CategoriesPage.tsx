import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Archive, ArchiveRestore, ArrowDown, ArrowUp, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { PageHeader } from '@/core/layout/PageHeader'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { personColor } from '@/core/lib/palette'
import { useToast } from '@/core/toast/useToast'
import { Button } from '@/ui/Button'
import { Card, CardHeader, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { categoriesQuery, useDeleteCategory, useReorderCategories, useSaveCategory } from '@/modules/time/api'
import { CategoryIcon } from '@/modules/time/components/bits'
import { CategoryForm } from '@/modules/time/components/CategoryForm'
import { useT } from '@/modules/time/i18n'
import { fmtDuration } from '@/modules/time/lib/time'
import type { Category } from '@/modules/time/types'

/** Add, rename, recolor, reorder, archive and delete categories (?new=1 opens "add"). */
export function CategoriesPage() {
  const t = useT()
  const toast = useToast()
  const cats = useQuery(categoriesQuery)
  const save = useSaveCategory()
  const del = useDeleteCategory()
  const reorder = useReorderCategories()
  const [adding, setAdding] = useSearchFlag('new')
  const [editing, setEditing] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const active = (cats.data ?? []).filter((c) => !c.archived)
  const archived = (cats.data ?? []).filter((c) => c.archived)

  const move = (i: number, d: -1 | 1) => {
    const ids = active.map((c) => c.id)
    ;[ids[i], ids[i + d]] = [ids[i + d], ids[i]]
    reorder.mutate(ids, { onError: (e) => toast(e.message, 'err') })
  }
  const setArchived = (c: Category, on: boolean) =>
    save.mutate(
      { id: c.id, name: c.name, icon: c.icon, color: c.color, daily_goal_minutes: c.daily_goal_minutes, archived: on },
      { onSuccess: () => toast(on ? t('cats.archivedToast', { name: c.name }) : t('cats.restoredToast', { name: c.name })), onError: (e) => toast(e.message, 'err') },
    )

  const header = (
    <PageHeader
      title={t('cats.title')}
      subtitle={t('cats.subtitle')}
      actions={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={15} /> {t('cats.add')}</Button>}
    />
  )
  if (cats.error && !cats.data) {
    return (
      <>
        {header}
        <Card><EmptyState icon={AlertTriangle} title={t('cats.loadFailed')} action={<Button onClick={() => cats.refetch()}>{t('common.retry')}</Button>}>{cats.error.message}</EmptyState></Card>
      </>
    )
  }

  const row = (c: Category, i: number, list: Category[]) => (
    <li key={c.id} className="tm-cat-row" style={{ '--c': personColor(c.color) } as CSSProperties}>
      {!c.archived && (
        <span className="tm-order">
          <Button variant="ghost" size="sm" icon aria-label={t('cats.up')} title={t('cats.up')} disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}><ArrowUp size={14} /></Button>
          <Button variant="ghost" size="sm" icon aria-label={t('cats.down')} title={t('cats.down')} disabled={i === list.length - 1 || reorder.isPending} onClick={() => move(i, 1)}><ArrowDown size={14} /></Button>
        </span>
      )}
      <CategoryIcon category={c} />
      <span className="tm-cat-main">
        <b>{c.name}</b>
        <span>
          {c.daily_goal_minutes > 0 ? t('cats.goal', { d: fmtDuration(c.daily_goal_minutes * 60) }) : t('cats.noGoal')}
          {' · '}
          {t('cats.entries', { count: c.entries })}
        </span>
      </span>
      <span className="tm-cat-actions">
        <Button variant="ghost" size="sm" icon aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setEditing(c)}><Pencil size={14} /></Button>
        {c.archived ? (
          <Button variant="ghost" size="sm" icon aria-label={t('cats.restore')} title={t('cats.restore')} onClick={() => setArchived(c, false)}><ArchiveRestore size={14} /></Button>
        ) : (
          <Button variant="ghost" size="sm" icon aria-label={t('cats.archive')} title={t('cats.archive')} onClick={() => setArchived(c, true)}><Archive size={14} /></Button>
        )}
        <Button variant="ghost" size="sm" icon aria-label={t('common.delete')} title={t('common.delete')} onClick={() => setDeleting(c)}><Trash2 size={14} /></Button>
      </span>
    </li>
  )

  return (
    <>
      {header}
      <Card className="mb-4">
        <CardHeader title={t('cats.active')} subtitle={t('cats.activeSub')} />
        {!cats.data ? (
          <div className="p-5"><Skeleton /><Skeleton className="mt-3" /><Skeleton className="mt-3" /></div>
        ) : active.length ? (
          <ul className="tm-cat-list">{active.map(row)}</ul>
        ) : (
          <EmptyState icon={Tags} title={t('tiles.none')} action={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={15} /> {t('cats.add')}</Button>}>{t('tiles.noneBody')}</EmptyState>
        )}
      </Card>

      {archived.length > 0 && (
        <Card>
          <CardHeader title={t('cats.archivedTitle')} subtitle={t('cats.archivedSub')} />
          <ul className="tm-cat-list archived">{archived.map(row)}</ul>
        </Card>
      )}

      {adding && <CategoryForm onClose={() => setAdding(false)} />}
      {editing && <CategoryForm category={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Modal
          title={t('cats.deleteTitle', { name: deleting.name })}
          description={deleting.entries ? t('cats.deleteDesc', { count: deleting.entries }) : t('cats.deleteDescEmpty')}
          confirmLabel={t('common.delete')}
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await del.mutateAsync(deleting.id)
            toast(t('cats.deleted', { name: deleting.name }))
          }}
        />
      )}
    </>
  )
}

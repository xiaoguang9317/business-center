import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, LogOut, MonitorSmartphone, Search, UserX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { fmtDateTime, initials, relTime } from '@/core/lib/format'
import { Button } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { usersQuery } from '@/modules/identity/api/admin'
import { allSessionsQuery } from '@/modules/identity/api/sessions'
import { DeviceInfo, SignOutEverywhereDialog, SignOutSessionDialog } from '@/modules/identity/components/SessionBits'
import { useT } from '@/modules/identity/i18n'
import { deviceLabel, parseUserAgent } from '@/modules/identity/lib/userAgent'
import type { Session } from '@/modules/identity/types'

type UserRef = { id: string; username: string; name: string }
type Dialog = { kind: 'one'; session: Session } | { kind: 'all'; user: UserRef }

/** Administration: everyone's active sign-in sessions, with sign-out. */
export function SessionsPage() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const userId = params.get('user') ?? ''
  const users = useQuery(usersQuery)
  const sessions = useQuery(allSessionsQuery(userId || undefined))
  const [q, setQ] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const filteredUser = userId ? users.data?.find((u) => u.id === userId) : undefined

  const setUser = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (id) next.set('user', id)
        else next.delete('user')
        return next
      },
      { replace: true },
    )

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!sessions.data || !needle) return sessions.data
    return sessions.data.filter((s) =>
      [s.username, s.name, s.ip, deviceLabel(parseUserAgent(s.user_agent))].some((v) => v.toLowerCase().includes(needle)),
    )
  }, [sessions.data, q])

  const everywhere = (user: UserRef) => setDialog({ kind: 'all', user })

  const rowActions = (s: Session) => (
    <div className="row-actions">
      {!userId && (
        <Button
          variant="ghost"
          size="sm"
          icon
          title={t('sessions.signOutAll')}
          aria-label={t('sessions.signOutAllAria', { user: s.name || s.username })}
          onClick={() => everywhere({ id: s.user_id, username: s.username, name: s.name })}
        >
          <UserX size={15} />
        </Button>
      )}
      <Button variant="ghost" size="sm" aria-label={t('sessions.signOutAria', { user: s.name || s.username })} onClick={() => setDialog({ kind: 'one', session: s })}>
        <LogOut size={15} /> {t('sessions.signOut')}
      </Button>
    </div>
  )

  const userCell = (s: Session) => (
    <div className="user-cell">
      <div className="avatar">{initials(s.username)}</div>
      <div className="min-w-0">
        <div className="font-medium">{s.name || s.username}</div>
        <div className="sub">@{s.username}</div>
      </div>
    </div>
  )

  return (
    <>
      <PageHeader
        title={t('sessions.title')}
        subtitle={t('sessions.subtitle')}
        actions={
          filteredUser && sessions.data?.length ? (
            <Button variant="danger" onClick={() => everywhere(filteredUser)}>
              <UserX size={15} /> {t('sessions.signOutAll')}
            </Button>
          ) : undefined
        }
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input className="input" type="search" placeholder={t('sessions.search')} aria-label={t('sessions.searchLabel')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="select" aria-label={t('sessions.userFilter')} value={userId} onChange={(e) => setUser(e.target.value)}>
            <option value="">{t('sessions.allUsers')}</option>
            {userId && !filteredUser && <option value={userId}>{t('sessions.oneUser')}</option>}
            {users.data?.map((u) => (
              <option key={u.id} value={u.id}>{u.name ? `${u.name} (@${u.username})` : u.username}</option>
            ))}
          </select>
          {sessions.data && <span className="text-[13px] text-muted">{t('sessions.count', { count: sessions.data.length })}</span>}
        </div>

        {sessions.error && !sessions.data ? (
          <EmptyState icon={AlertTriangle} title={t('sessions.loadError')} action={<Button onClick={() => sessions.refetch()}>{t('common.retry')}</Button>}>{sessions.error.message}</EmptyState>
        ) : !shown ? (
          <div className="p-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}</div>
        ) : !sessions.data?.length ? (
          <EmptyState
            icon={MonitorSmartphone}
            title={t('sessions.empty')}
            action={userId ? <Button onClick={() => setUser('')}>{t('sessions.showAll')}</Button> : undefined}
          >
            {filteredUser ? t('sessions.emptyUser', { user: filteredUser.name || filteredUser.username }) : t('sessions.emptyAll')}
          </EmptyState>
        ) : !shown.length ? (
          <EmptyState icon={Search} title={t('sessions.noMatch')}>{t('users.tryOther')}</EmptyState>
        ) : (
          <>
            <div className="table-wrap sess-table">
              <table className="t">
                <thead>
                  <tr>
                    <th>{t('sessions.col.user')}</th>
                    <th>{t('sessions.col.device')}</th>
                    <th>{t('sessions.col.ip')}</th>
                    <th>{t('sessions.col.created')}</th>
                    <th>{t('sessions.col.lastSeen')}</th>
                    <th>{t('sessions.col.expires')}</th>
                    <th className="text-right!">{t('sessions.col.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <tr key={s.id} className="cursor-default!">
                      <td>{userCell(s)}</td>
                      <td><DeviceInfo ua={s.user_agent} current={s.current} /></td>
                      <td className="mono">{s.ip || '—'}</td>
                      <td className="sub">{fmtDateTime(s.created_at)}</td>
                      <td className="sub" title={fmtDateTime(s.last_seen_at)}>{relTime(s.last_seen_at)}</td>
                      <td className="sub">{s.expires_at ? fmtDateTime(s.expires_at) : t('sessions.never')}</td>
                      <td>{rowActions(s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="sess-cards">
              {shown.map((s) => (
                <li key={s.id}>
                  <div className="flex items-start justify-between gap-3">
                    {userCell(s)}
                    {rowActions(s)}
                  </div>
                  <DeviceInfo ua={s.user_agent} current={s.current} sub={s.ip || '—'} />
                  <dl>
                    <dt>{t('sessions.col.lastSeen')}</dt>
                    <dd title={fmtDateTime(s.last_seen_at)}>{relTime(s.last_seen_at)}</dd>
                    <dt>{t('sessions.col.created')}</dt>
                    <dd>{fmtDateTime(s.created_at)}</dd>
                    <dt>{t('sessions.col.expires')}</dt>
                    <dd>{s.expires_at ? fmtDateTime(s.expires_at) : t('sessions.never')}</dd>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {dialog?.kind === 'one' && <SignOutSessionDialog admin session={dialog.session} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'all' && <SignOutEverywhereDialog user={dialog.user} onClose={() => setDialog(null)} />}
    </>
  )
}

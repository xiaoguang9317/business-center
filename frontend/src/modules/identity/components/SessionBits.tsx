import { Monitor, Smartphone } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAuth } from '@/core/auth/useAuth'
import { useToast } from '@/core/toast/useToast'
import { Modal } from '@/ui/Overlay'
import { useAdminRevokeSession, useRevokeMySession, useRevokeUserSessions } from '@/modules/identity/api/sessions'
import { useT } from '@/modules/identity/i18n'
import { deviceLabel, parseUserAgent } from '@/modules/identity/lib/userAgent'
import type { Session } from '@/modules/identity/types'

/** Device icon + "Chrome on Windows", with the raw User-Agent as a tooltip. */
export function DeviceInfo({ ua, current, sub }: { ua: string; current?: boolean; sub?: ReactNode }) {
  const t = useT()
  const parsed = parseUserAgent(ua)
  const Icon = parsed.mobile ? Smartphone : Monitor
  return (
    <div className="device-cell" title={ua || undefined}>
      <span className="device-ico" aria-label={parsed.mobile ? t('device.mobile') : t('device.desktop')}>
        <Icon size={16} />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 font-medium">
          <span className="truncate">{deviceLabel(parsed)}</span>
          {current && <span className="badge-you">{t('sessions.thisDevice')}</span>}
        </div>
        {sub && <div className="sub">{sub}</div>}
      </div>
    </div>
  )
}

/**
 * Confirms signing one session out. `admin` uses the administration endpoint
 * (any user's session); otherwise it must be one of your own. Signing out the
 * current session signs you out here too.
 */
export function SignOutSessionDialog({ session, admin, onClose }: { session: Session; admin?: boolean; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const auth = useAuth()
  const mine = useRevokeMySession()
  const any = useAdminRevokeSession()
  const device = deviceLabel(parseUserAgent(session.user_agent))
  const user = session.name || session.username
  return (
    <Modal
      title={t('sessions.revoke.title')}
      description={
        session.current
          ? t('sessions.revoke.descSelf')
          : admin
            ? t('sessions.revoke.desc', { user, device, ip: session.ip || '—' })
            : t('sessions.revoke.descOwn', { device, ip: session.ip || '—' })
      }
      confirmLabel={t('sessions.revoke.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        await (admin ? any : mine).mutateAsync(session.id)
        if (session.current) {
          auth.logout()
          return
        }
        toast(t('sessions.revoke.done'))
      }}
    />
  )
}

/** Confirms signing a user out of every session (for yourself, this browser stays signed in). */
export function SignOutEverywhereDialog({ user, onClose }: { user: { id: string; username: string; name?: string }; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const { user: me } = useAuth()
  const revoke = useRevokeUserSessions()
  const self = user.id === me?.id
  const label = user.name || user.username
  return (
    <Modal
      title={t('sessions.all.title', { user: label })}
      description={self ? t('sessions.all.descSelf') : t('sessions.all.desc', { user: label })}
      confirmLabel={t('sessions.all.confirm')}
      danger
      onClose={onClose}
      onConfirm={async () => {
        const res = await revoke.mutateAsync(user.id)
        const n = res?.signed_out ?? 0
        toast(n ? t('sessions.all.done', { user: label, count: n }) : t('sessions.all.none', { user: label }))
      }}
    />
  )
}

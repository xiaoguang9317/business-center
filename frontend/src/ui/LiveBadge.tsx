import { useEffect, useState } from 'react'
import { intlLocale } from '@/core/i18n/locale'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'

/** "now", "1 minute ago" … in the current language. */
function ago(ms: number) {
  const f = new Intl.RelativeTimeFormat(intlLocale(), { numeric: 'auto' })
  const s = Math.round((Date.now() - ms) / 1000)
  if (s < 45) return f.format(0, 'second')
  if (s < 3600) return f.format(-Math.round(s / 60), 'minute')
  return f.format(-Math.round(s / 3600), 'hour')
}

/**
 * A pulsing "Live" pill for data that refreshes on its own: when it was last
 * updated (ticking), a spinning ring while a refresh runs, and a short flash
 * when new data lands. Pass the query's dataUpdatedAt and isFetching.
 */
export function LiveBadge({ updatedAt, fetching, className }: { updatedAt: number; fetching?: boolean; className?: string }) {
  const t = useT()
  const [, tick] = useState(0)
  const [flash, setFlash] = useState(false)
  const [last, setLast] = useState(updatedAt)

  // new data: flash once
  if (updatedAt !== last) {
    setLast(updatedAt)
    setFlash(true)
  }
  useEffect(() => {
    if (!flash) return
    const id = window.setTimeout(() => setFlash(false), 1200)
    return () => window.clearTimeout(id)
  }, [flash])
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 15_000)
    return () => window.clearInterval(id)
  }, [])

  const status = fetching ? t('live.refreshing') : updatedAt ? t('live.updated', { when: ago(updatedAt) }) : ''
  return (
    <span className={cn('live-badge', fetching && 'is-fetching', flash && 'is-flash', className)} role="status" aria-label={t('live.aria', { status })}>
      <span className="live-dot" aria-hidden="true" />
      <b>{t('live.label')}</b>
      {status && <span className="live-when" aria-hidden="true">{status}</span>}
    </span>
  )
}

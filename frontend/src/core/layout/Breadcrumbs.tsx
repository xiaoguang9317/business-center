import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { Link, useMatches } from 'react-router'
import { text, type Text } from '@/core/i18n/messages'
import { useT } from '@/core/i18n/strings'

/** Builds the trail from `handle.crumb` on the matched routes. */
export function Breadcrumbs() {
  const matches = useMatches()
  const t = useT()
  const crumbs = matches
    .filter((m) => (m.handle as { crumb?: Text } | undefined)?.crumb)
    .map((m) => ({ label: text((m.handle as { crumb: Text }).crumb), to: m.pathname }))
  const trail = [{ label: t('shell.home'), to: '/' }, ...crumbs]

  return (
    <nav className="crumbs" aria-label={t('shell.breadcrumb')}>
      {trail.map((c, i) => {
        const last = i === trail.length - 1
        return (
          <Fragment key={c.to + i}>
            {i > 0 && <ChevronRight size={14} />}
            {last ? <span className="cur" aria-current="page">{c.label}</span> : <Link to={c.to}>{c.label}</Link>}
          </Fragment>
        )
      })}
    </nav>
  )
}

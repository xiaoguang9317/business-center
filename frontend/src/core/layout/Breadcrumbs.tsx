import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { Link, useMatches } from 'react-router'

/** Builds the trail from `handle.crumb` on the matched routes. */
export function Breadcrumbs() {
  const matches = useMatches()
  const crumbs = matches
    .filter((m) => (m.handle as { crumb?: string } | undefined)?.crumb)
    .map((m) => ({ label: (m.handle as { crumb: string }).crumb, to: m.pathname }))
  const trail = [{ label: 'Home', to: '/' }, ...crumbs]

  return (
    <nav className="crumbs" aria-label="Breadcrumb">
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

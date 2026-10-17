import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { nf } from '@/core/lib/format'

/**
 * Page numbers to show around the current page: always the first and last,
 * the current one and its neighbours, with "…" for the gaps. 1-based.
 */
function pageItems(page: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const out: (number | 'gap')[] = [1]
  const from = Math.max(2, Math.min(page - 1, pages - 4))
  const to = Math.min(pages - 1, Math.max(page + 1, 5))
  if (from > 2) out.push('gap')
  for (let p = from; p <= to; p++) out.push(p)
  if (to < pages - 1) out.push('gap')
  out.push(pages)
  return out
}

/**
 * Table pagination: "101–125 of 356", rows per page, numbered pages with
 * first / previous / next / last, and a box to jump to a page. `page` is 1-based.
 */
export function Pager({ page, total, size, sizes, onPage, onSize }: {
  page: number
  total: number
  size: number
  /** choices for rows per page; omit to hide the selector */
  sizes?: number[]
  onPage: (page: number) => void
  onSize?: (size: number) => void
}) {
  const t = useT()
  const pages = Math.max(1, Math.ceil(total / size))
  const cur = Math.min(Math.max(1, page), pages)
  const [jump, setJump] = useState('')
  const go = (p: number) => {
    const n = Math.min(Math.max(1, Math.round(p)), pages)
    if (n !== cur) onPage(n)
  }
  const submitJump = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(jump)
    if (Number.isFinite(n) && n >= 1) go(n)
    setJump('')
  }
  if (total === 0) return null
  const from = (cur - 1) * size + 1
  const to = Math.min(total, cur * size)

  return (
    <nav className="pager" aria-label={t('pager.label')}>
      <div className="pager-info">
        <span className="tabular-nums">{t('pager.range', { from: nf.format(from), to: nf.format(to), total: nf.format(total) })}</span>
        {sizes && onSize && (
          <label className="pager-size">
            <span>{t('pager.perPage')}</span>
            <select className="select" value={size} onChange={(e) => onSize(Number(e.target.value))}>
              {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
      </div>
      {pages > 1 && (
        <div className="pager-nav">
          <button type="button" className="pager-btn pager-edge" disabled={cur === 1} onClick={() => go(1)} aria-label={t('pager.first')} title={t('pager.first')}><ChevronsLeft size={15} /></button>
          <button type="button" className="pager-btn" disabled={cur === 1} onClick={() => go(cur - 1)} aria-label={t('pager.prev')} title={t('pager.prev')}><ChevronLeft size={15} /></button>
          <span className="pager-pages">
            {pageItems(cur, pages).map((p, i) =>
              p === 'gap' ? (
                <span key={`gap-${i}`} className="pager-gap" aria-hidden="true">…</span>
              ) : (
                <button
                  key={p}
                  type="button"
                  className={cn('pager-btn pager-num', p === cur && 'on')}
                  aria-current={p === cur ? 'page' : undefined}
                  aria-label={t('pager.page', { n: p })}
                  onClick={() => go(p)}
                >
                  {nf.format(p)}
                </button>
              ),
            )}
          </span>
          <button type="button" className="pager-btn" disabled={cur === pages} onClick={() => go(cur + 1)} aria-label={t('pager.next')} title={t('pager.next')}><ChevronRight size={15} /></button>
          <button type="button" className="pager-btn pager-edge" disabled={cur === pages} onClick={() => go(pages)} aria-label={t('pager.last')} title={t('pager.last')}><ChevronsRight size={15} /></button>
          {pages > 7 && (
            <form className="pager-jump" onSubmit={submitJump}>
              <label>
                <span>{t('pager.goTo')}</span>
                <input className="input" type="number" min={1} max={pages} inputMode="numeric" placeholder={String(cur)} value={jump} onChange={(e) => setJump(e.target.value)} aria-label={t('pager.goToAria', { pages })} />
              </label>
            </form>
          )}
        </div>
      )}
    </nav>
  )
}

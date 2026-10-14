import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ChevronLeft, ChevronRight, KeyRound, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button, LinkButton } from '@/ui/Button'
import { Card, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { StatusPill } from '@/modules/licensing/components/StatusPill'
import { Segmented } from '@/ui/inputs'
import { productsQuery } from '@/modules/licensing/api/products'
import { fmtDate, nf } from '@/core/lib/format'
import type { LicenseState } from '@/modules/licensing/types'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'
import { licensesQuery, PAGE_SIZE } from '@/modules/licensing/api/licenses'
import { LicenseDrawer } from '@/modules/licensing/components/LicenseDrawer'
import { useT } from '@/modules/licensing/i18n'

const STATES: (LicenseState | '')[] = ['', 'active', 'expired', 'revoked']

export function LicensesPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const state = (params.get('state') ?? '') as LicenseState | ''
  const product = params.get('product') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1)
  const openId = params.get('id')

  const [search, setSearch] = useState(q)
  const can = useCan()
  const t = useT()
  const products = useQuery(productsQuery)
  const list = useQuery(licensesQuery({ q, state, product, page }))

  /** Update URL params; filters reset paging. */
  const update = (patch: Record<string, string | null>, keepPage = false) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        if (!keepPage && !('page' in patch)) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  // debounce the search box into the URL
  useEffect(() => {
    if (search.trim() === q) return
    const t = setTimeout(() => update({ q: search.trim() || null }), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const clearFilters = () => {
    setSearch('')
    setParams({}, { replace: true })
  }

  const data = list.data
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1
  const filtered = !!(q || state || product)
  const stateOptions = STATES.map((v) => ({ value: v, label: t(v ? `state.${v}` : 'state.all') }))

  return (
    <>
      <PageHeader
        title={t('nav.licenses')}
        subtitle={t('licenses.subtitle')}
        actions={can(P.LicensesCreate) && <LinkButton to="/licensing/licenses/new" variant="primary"><Plus size={15} /> {t('common.newLicense')}</LinkButton>}
      />
      <Card>
        <div className="toolbar">
          <div className="input-icon search">
            <Search size={15} />
            <input
              id="search"
              className="input"
              type="search"
              placeholder={t('licenses.searchPlaceholder')}
              aria-label={t('licenses.searchAria')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Segmented label={t('licenses.filterStatus')} options={stateOptions} value={state} onChange={(v) => update({ state: v || null })} />
          <select className="select" aria-label={t('licenses.filterProduct')} value={product} onChange={(e) => update({ product: e.target.value || null })}>
            <option value="">{t('licenses.allProducts')}</option>
            {products.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        {list.error && !data ? (
          <EmptyState icon={AlertTriangle} title={t('licenses.loadError')} action={<Button onClick={() => list.refetch()}>{t('common.retry')}</Button>}>
            {list.error.message}
          </EmptyState>
        ) : !data ? (
          <div className="p-4">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="my-3.5" />)}
          </div>
        ) : !data.items.length ? (
          filtered ? (
            <EmptyState icon={Search} title={t('licenses.noMatch')} action={<Button onClick={clearFilters}>{t('licenses.clearFilters')}</Button>}>
              {t('licenses.noMatchHint')}
            </EmptyState>
          ) : (
            <EmptyState icon={KeyRound} title={t('licenses.empty')} action={can(P.LicensesCreate) && <LinkButton to="/licensing/licenses/new" variant="primary"><Plus size={15} /> {t('cmd.generate')}</LinkButton>}>
              {can(P.LicensesCreate) ? t('licenses.emptyCreate') : t('licenses.emptyView')}
            </EmptyState>
          )
        ) : (
          <>
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>{t('field.licenseKey')}</th><th>{t('field.payload')}</th><th>{t('field.customer')}</th><th>{t('field.product')}</th><th>{t('field.status')}</th><th>{t('field.expires')}</th><th>{t('field.issued')}</th>
                  </tr>
                </thead>
                <tbody className={list.isPlaceholderData ? 'opacity-60' : undefined}>
                  {data.items.map((l) => (
                    <tr
                      key={l.id}
                      tabIndex={0}
                      onClick={() => update({ id: l.id }, true)}
                      onKeyDown={(e) => e.key === 'Enter' && update({ id: l.id }, true)}
                    >
                      <td>
                        <div className="key-cell">
                          {l.license_key}
                          <CopyButton text={l.license_key} label={t('field.licenseKey')} className="copy-mini" />
                        </div>
                      </td>
                      <td className="mono">{l.payload}</td>
                      <td>
                        {l.customer_name || l.customer_email ? (
                          <>
                            <div>{l.customer_name || l.customer_email}</div>
                            {l.customer_name && l.customer_email && <div className="sub">{l.customer_email}</div>}
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>{l.product_name}</td>
                      <td><StatusPill state={l.state} /></td>
                      <td>{l.expires_at ? fmtDate(l.expires_at) : <span className="muted">{t('common.never')}</span>}</td>
                      <td className="sub">{fmtDate(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span>
                {t('licenses.showing', { from: (page - 1) * PAGE_SIZE + 1, to: Math.min(page * PAGE_SIZE, data.total), total: nf.format(data.total) })}
              </span>
              <div className="btns">
                <Button size="sm" disabled={page <= 1} onClick={() => update({ page: page - 1 > 1 ? String(page - 1) : null }, true)}>
                  <ChevronLeft size={15} /> {t('licenses.prev')}
                </Button>
                <Button size="sm" disabled={page >= pages} onClick={() => update({ page: String(page + 1) }, true)}>
                  {t('licenses.next')} <ChevronRight size={15} />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {openId && <LicenseDrawer id={openId} onClose={() => update({ id: null }, true)} />}
    </>
  )
}

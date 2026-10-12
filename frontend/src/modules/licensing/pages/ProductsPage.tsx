import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, List, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchFlag } from '@/core/hooks/useSearchFlag'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button, LinkButton } from '@/ui/Button'
import { Card, EmptyState, Skeleton } from '@/ui/display'
import { Modal } from '@/ui/Overlay'
import { fmtDate, initials, nf } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import type { Product } from '@/modules/licensing/types'
import { productsQuery, useDeleteProduct } from '@/modules/licensing/api/products'
import { NewProductModal } from '@/modules/licensing/components/NewProductModal'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'

const LOGO_COLORS = [
  ['#7C6CFF', '#4E3FD8'],
  ['#24C6A0', '#118A70'],
  ['#FF8A5B', '#E2543A'],
  ['#4BA3FF', '#2563EB'],
  ['#F062B0', '#B83280'],
  ['#F5B544', '#C27C0E'],
]

function logoGradient(code: string) {
  let h = 0
  for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const [a, b] = LOGO_COLORS[h % LOGO_COLORS.length]
  return `linear-gradient(135deg, ${a}, ${b})`
}

export function ProductsPage() {
  const { data: products, error, refetch } = useQuery(productsQuery)
  const del = useDeleteProduct()
  const toast = useToast()
  const [creating, setCreating] = useSearchFlag('new')
  const can = useCan()
  const manage = can(P.ProductsManage)
  const [deleting, setDeleting] = useState<Product | null>(null)

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Each license is issued for exactly one product."
        actions={manage && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={15} /> New product</Button>}
      />

      {error && !products ? (
        <Card><EmptyState icon={AlertTriangle} title="Could not load products" action={<Button onClick={() => refetch()}>Retry</Button>}>{error.message}</EmptyState></Card>
      ) : !products ? (
        <div className="products">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="card product"><Skeleton className="w-1/2" /><Skeleton /><Skeleton className="w-2/3" /></div>
          ))}
        </div>
      ) : (
        <div className="products">
          {products.map((p) => (
            <article key={p.id} className="card product">
              <div className="head">
                <div className="logo" style={{ background: logoGradient(p.code) }}>{initials(p.name)}</div>
                <div className="min-w-0">
                  <h3>{p.name}</h3>
                  <div className="code">{p.code}</div>
                </div>
              </div>
              <p className="desc">{p.description || <span className="muted">No description</span>}</p>
              <div className="nums">
                <div><span>Licenses</span><b>{nf.format(p.license_count)}</b></div>
                <div><span>Active</span><b>{nf.format(p.active_count)}</b></div>
                <div><span>Created</span><b className="text-[13px] font-medium!">{fmtDate(p.created_at)}</b></div>
              </div>
              <div className="foot">
                {can(P.LicensesView) && <LinkButton size="sm" to={`/licensing/licenses?product=${p.id}`}><List size={15} /> Licenses</LinkButton>}
                {can(P.LicensesCreate) && <LinkButton size="sm" to={`/licensing/licenses/new?product=${p.id}`}><Plus size={15} /> Issue</LinkButton>}
                <span className="flex-1" />
                {manage && <Button
                  variant="ghost"
                  size="sm"
                  icon
                  disabled={p.license_count > 0}
                  title={p.license_count ? 'Products with licenses cannot be deleted' : 'Delete product'}
                  aria-label={`Delete ${p.name}`}
                  onClick={() => setDeleting(p)}
                >
                  <Trash2 size={15} />
                </Button>}
              </div>
            </article>
          ))}
          {manage && (
            <button type="button" className="card product add" onClick={() => setCreating(true)}>
              <span className="plus"><Plus /></span>
              <b>Add a product</b>
              <span className="muted text-[13px]">Name + short code</span>
            </button>
          )}
        </div>
      )}

      {creating && <NewProductModal onClose={() => setCreating(false)} />}
      {deleting && (
        <Modal
          title="Delete product?"
          description={<>“{deleting.name}” will be removed permanently.</>}
          confirmLabel="Delete"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await del.mutateAsync(deleting.id)
            toast('Product deleted')
          }}
        />
      )}
    </>
  )
}

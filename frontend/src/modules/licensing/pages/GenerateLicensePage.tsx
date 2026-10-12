import { useQuery } from '@tanstack/react-query'
import { Check, Dices, List, Package, Plus, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/core/layout/PageHeader'
import { LicenseCard } from '@/modules/licensing/components/LicenseCard'
import { Button } from '@/ui/Button'
import { Card, CopyButton, EmptyState, Skeleton } from '@/ui/display'
import { CodeInput, Field, Segmented, TagInput } from '@/ui/inputs'
import { NewProductModal } from '@/modules/licensing/components/NewProductModal'
import { productsQuery } from '@/modules/licensing/api/products'
import { useScramble } from '@/modules/licensing/hooks/useScramble'
import { isCompleteCode } from '@/modules/licensing/lib/code'
import { fmtDate, isoDateFromToday } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import type { License } from '@/modules/licensing/types'
import { P } from '@/modules/licensing/permissions'
import { useCan } from '@/core/auth/useAuth'
import { LicenseDrawer } from '@/modules/licensing/components/LicenseDrawer'
import { randomPayload, useCreateLicense } from '@/modules/licensing/api/licenses'

type Expiry = 'never' | '30' | '365' | 'custom'

const EXPIRY_OPTIONS: { value: Expiry; label: string }[] = [
  { value: 'never', label: 'Perpetual' },
  { value: '30', label: '30 days' },
  { value: '365', label: '1 year' },
  { value: 'custom', label: 'Custom' },
]

const EMPTY = { payload: '', name: '', email: '', features: [] as string[], notes: '', expiry: 'never' as Expiry, date: '' }

export function GenerateLicensePage() {
  const products = useQuery(productsQuery)
  const [params] = useSearchParams()
  const [showNewProduct, setShowNewProduct] = useState(false)
  const can = useCan()
  const header = <PageHeader title="Generate license" subtitle="Sign a payload with Ed25519 and get a license key back." />

  if (!products.data) {
    return (
      <>
        {header}
        <Card className="p-5"><Skeleton className="mb-4" /><Skeleton className="w-2/3" /></Card>
      </>
    )
  }
  if (!products.data.length) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Package}
            title="Create a product first"
            action={can(P.ProductsManage) && <Button variant="primary" onClick={() => setShowNewProduct(true)}><Plus size={15} /> New product</Button>}
          >
            {can(P.ProductsManage)
              ? 'Licenses are issued for a product. Add one — it only needs a name and a short code.'
              : 'Licenses are issued for a product, and none exist yet. Ask someone who manages products to add one.'}
          </EmptyState>
        </Card>
        {showNewProduct && <NewProductModal onClose={() => setShowNewProduct(false)} />}
      </>
    )
  }
  const preselect = params.get('product')
  const initialProduct = products.data.some((p) => p.id === preselect) ? preselect! : products.data[0].id
  return (
    <>
      {header}
      <GenerateForm key={initialProduct} initialProduct={initialProduct} />
    </>
  )
}

function GenerateForm({ initialProduct }: { initialProduct: string }) {
  const { data: products = [] } = useQuery(productsQuery)
  const toast = useToast()
  const create = useCreateLicense()
  const [productId, setProductId] = useState(initialProduct)
  const [f, setF] = useState(EMPTY)
  const [payloadError, setPayloadError] = useState<string | null>(null)
  const [issued, setIssued] = useState<License | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const payloadRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)

  const product = products.find((p) => p.id === productId)
  const shownKey = useScramble(issued?.license_key ?? null)
  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => payloadRef.current?.focus(), [])

  const expiryDate = f.expiry === 'never' ? '' : f.expiry === 'custom' ? f.date : isoDateFromToday(Number(f.expiry))
  const validThru = expiryDate ? fmtDate(`${expiryDate}T12:00:00`) : f.expiry === 'custom' ? 'Pick a date' : 'Perpetual'

  const chooseExpiry = (v: Expiry) => {
    setF((s) => ({ ...s, expiry: v, date: v === 'custom' && !s.date ? isoDateFromToday(365) : s.date }))
    if (v === 'custom') setTimeout(() => dateRef.current?.focus(), 0)
  }

  const reset = () => {
    setF(EMPTY)
    setIssued(null)
    setPayloadError(null)
    payloadRef.current?.focus()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (f.payload && !isCompleteCode(f.payload)) {
      setPayloadError('Payload must be exactly 16 characters (XXXX-XXXX-XXXX-XXXX).')
      payloadRef.current?.focus()
      return
    }
    if (f.expiry === 'custom' && !f.date) {
      toast('Pick an expiry date', 'err')
      dateRef.current?.focus()
      return
    }
    try {
      const [license] = await Promise.all([
        create.mutateAsync({
          product_id: productId,
          payload: f.payload,
          customer_name: f.name,
          customer_email: f.email,
          features: f.features,
          notes: f.notes,
          expires_at: expiryDate,
        }),
        new Promise((r) => setTimeout(r, 350)), // let the signing state register
      ])
      setIssued(license)
      set('payload', license.payload)
      toast('License generated')
    } catch (err) {
      toast((err as Error).message, 'err')
    }
  }

  const locked = !!issued

  return (
    <div className="gen">
      <form className="card" onSubmit={submit} noValidate>
        <fieldset disabled={locked || create.isPending} className="contents">
          <div className="form-section">
            <h4><span className="n">1</span> Product &amp; payload</h4>
            <Field label="Product" htmlFor="g-product">
              <select id="g-product" className="select" value={productId} onChange={(e) => setProductId(e.target.value)}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
              </select>
            </Field>
            <Field
              label="Payload"
              htmlFor="g-payload"
              error={payloadError}
              hint="The machine ID / request code the license is bound to. 16 letters or digits — leave empty to generate one."
            >
              <div className="input-group">
                <CodeInput
                  ref={payloadRef}
                  id="g-payload"
                  value={f.payload}
                  invalid={!!payloadError}
                  onValueChange={(v) => {
                    set('payload', v)
                    setPayloadError(null)
                  }}
                />
                <div className="addon">
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        set('payload', await randomPayload())
                        setPayloadError(null)
                      } catch (err) {
                        toast((err as Error).message, 'err')
                      }
                    }}
                  >
                    <Dices size={15} /> Random
                  </Button>
                </div>
              </div>
            </Field>
          </div>

          <div className="form-section">
            <h4><span className="n">2</span> Customer</h4>
            <div className="row-2">
              <Field label="Name" htmlFor="g-name">
                <input id="g-name" className="input" placeholder="Acme Corp." maxLength={120} value={f.name} onChange={(e) => set('name', e.target.value)} />
              </Field>
              <Field label="Email" htmlFor="g-email">
                <input id="g-email" className="input" type="email" placeholder="billing@acme.com" maxLength={200} value={f.email} onChange={(e) => set('email', e.target.value)} />
              </Field>
            </div>
          </div>

          <div className="form-section">
            <h4><span className="n">3</span> Terms</h4>
            <Field label="Validity">
              <div className="flex flex-wrap items-center gap-2.5">
                <Segmented label="Validity" options={EXPIRY_OPTIONS} value={f.expiry} onChange={chooseExpiry} />
                {f.expiry === 'custom' && (
                  <input
                    ref={dateRef}
                    type="date"
                    className="input w-auto!"
                    aria-label="Expiry date"
                    min={isoDateFromToday(1)}
                    value={f.date}
                    onChange={(e) => set('date', e.target.value)}
                  />
                )}
              </div>
            </Field>
            <Field label="Features" htmlFor="g-feature" hint="Signed into the license, so clients can trust them.">
              <TagInput id="g-feature" value={f.features} onChange={(v) => set('features', v)} placeholder="Type a feature and press Enter — e.g. pro, export, sso" />
            </Field>
            <Field label="Internal notes" htmlFor="g-notes">
              <textarea
                id="g-notes"
                className="textarea"
                placeholder="Order #, contract reference… (not signed, only visible here)"
                maxLength={2000}
                value={f.notes}
                onChange={(e) => set('notes', e.target.value)}
              />
            </Field>
          </div>
        </fieldset>

        <div className="form-foot">
          <Button variant="ghost" onClick={reset}>Reset</Button>
          <Button type="submit" variant="primary" disabled={locked} loading={create.isPending} loadingText="Signing…">
            <Sparkles size={15} /> Sign &amp; generate
          </Button>
        </div>
      </form>

      <aside className="preview">
        <LicenseCard
          productName={product?.name ?? ''}
          productCode={product?.code ?? ''}
          licenseKey={issued ? shownKey : null}
          payload={f.payload || 'auto-generated'}
          customer={f.name.trim() || '—'}
          validThru={validThru}
          signer={issued ? <>ED25519<br />kid {issued.kid}</> : <>ED25519<br />unsigned</>}
          revealId={issued?.id}
        />

        {issued ? (
          <div>
            <div className="success-banner">
              <Check size={22} />
              <div>
                <b>License signed &amp; saved</b>
                <span>Send the payload and key to your customer.</span>
              </div>
            </div>
            <div className="result-actions mt-4">
              <CopyButton variant="primary" size="md" text={`Payload: ${issued.payload}\nLicense key: ${issued.license_key}`} label="Payload and key">
                Copy payload + key
              </CopyButton>
              <CopyButton variant="default" size="md" text={issued.license_key} label="License key">Copy key</CopyButton>
              <CopyButton variant="default" size="md" text={issued.activation_token} label="Activation token">Copy token</CopyButton>
              <Button onClick={() => setOpenId(issued.id)}><List size={15} /> View details</Button>
              <Button onClick={reset}><Plus size={15} /> Issue another</Button>
            </div>
          </div>
        ) : (
          <Card className="howto">
            <h4>How it works</h4>
            <ol>
              <li>The payload, product, customer, features and expiry are serialized as claims.</li>
              <li>The server signs the claims with its private <b>Ed25519</b> key.</li>
              <li>The license key is the signature&apos;s fingerprint: SHA-256 → first 80 bits → base32.</li>
              <li>Anyone can verify the pair against the API; clients can verify the activation token offline.</li>
            </ol>
          </Card>
        )}
      </aside>

      {openId && <LicenseDrawer id={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}

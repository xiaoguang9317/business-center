import { useState } from 'react'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { useToast } from '@/core/toast/useToast'
import type { Product } from '@/modules/licensing/types'
import { useCreateProduct } from '@/modules/licensing/api/products'

const toCode = (name: string) =>
  name
    .toUpperCase()
    .normalize('NFKD')
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)

export function NewProductModal({ onClose, onCreated }: { onClose: () => void; onCreated?: (p: Product) => void }) {
  const create = useCreateProduct()
  const toast = useToast()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [codeTouched, setCodeTouched] = useState(false)
  const [description, setDescription] = useState('')

  return (
    <Modal
      title="New product"
      description="Licenses are issued per product. The code is embedded in every signed license."
      confirmLabel="Create product"
      onClose={onClose}
      onConfirm={async () => {
        const p = await create.mutateAsync({ name, code, description })
        toast(`Product “${p.name}” created`)
        onCreated?.(p)
      }}
    >
      <Field label="Name" htmlFor="p-name">
        <input
          id="p-name"
          className="input"
          placeholder="Photon Studio"
          maxLength={120}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            if (!codeTouched) setCode(toCode(e.target.value))
          }}
        />
      </Field>
      <Field label="Code" htmlFor="p-code" hint="2–32 characters: A–Z, 0–9, - or _. Can't be changed later.">
        <input
          id="p-code"
          className="input mono uppercase"
          placeholder="PHOTON-STUDIO"
          maxLength={32}
          value={code}
          onChange={(e) => {
            setCodeTouched(true)
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
          }}
        />
      </Field>
      <Field label={<>Description <span className="muted">(optional)</span></>} htmlFor="p-desc">
        <textarea id="p-desc" className="textarea" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </Modal>
  )
}

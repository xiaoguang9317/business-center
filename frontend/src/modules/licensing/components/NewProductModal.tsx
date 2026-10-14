import { useState } from 'react'
import { Field } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { useToast } from '@/core/toast/useToast'
import type { Product } from '@/modules/licensing/types'
import { useCreateProduct } from '@/modules/licensing/api/products'
import { useT } from '@/modules/licensing/i18n'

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
  const t = useT()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [codeTouched, setCodeTouched] = useState(false)
  const [description, setDescription] = useState('')

  return (
    <Modal
      title={t('common.newProduct')}
      description={t('newProduct.desc')}
      confirmLabel={t('newProduct.create')}
      onClose={onClose}
      onConfirm={async () => {
        const p = await create.mutateAsync({ name, code, description })
        toast(t('newProduct.created', { name: p.name }))
        onCreated?.(p)
      }}
    >
      <Field label={t('field.name')} htmlFor="p-name">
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
      <Field label={t('field.code')} htmlFor="p-code" hint={t('newProduct.codeHint')}>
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
      <Field label={t.rich('field.description', { m: (c) => <span className="muted">{c}</span> })} htmlFor="p-desc">
        <textarea id="p-desc" className="textarea" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </Modal>
  )
}

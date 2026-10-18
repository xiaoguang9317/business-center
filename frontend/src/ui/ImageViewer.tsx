import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '@/core/i18n/strings'
import { imageUrl } from '@/core/lib/images'

/** Full-size images over the page: arrows / ← → to move, Esc or a click outside to close. */
export function ImageViewer({ ids, start = 0, onClose }: { ids: string[]; start?: number; onClose: () => void }) {
  const t = useT()
  const [i, setI] = useState(start)
  const n = ids.length
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % n)
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + n) % n)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [n, onClose])
  if (!n) return null
  return createPortal(
    <div className="img-viewer" role="dialog" aria-modal="true" aria-label={t('image.viewer')} onClick={onClose}>
      <img src={imageUrl(ids[i])} alt="" onClick={(e) => e.stopPropagation()} />
      <button type="button" className="img-viewer-close" aria-label={t('common.close')} onClick={onClose}><X size={20} /></button>
      {n > 1 && (
        <>
          <button type="button" className="img-viewer-nav prev" aria-label={t('image.prev')} onClick={(e) => { e.stopPropagation(); setI((x) => (x - 1 + n) % n) }}><ChevronLeft size={22} /></button>
          <button type="button" className="img-viewer-nav next" aria-label={t('image.next')} onClick={(e) => { e.stopPropagation(); setI((x) => (x + 1) % n) }}><ChevronRight size={22} /></button>
          <span className="img-viewer-count">{i + 1} / {n}</span>
        </>
      )}
    </div>,
    document.body,
  )
}

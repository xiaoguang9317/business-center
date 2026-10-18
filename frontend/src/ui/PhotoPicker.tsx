import { Camera, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '@/core/i18n/strings'
import { cn } from '@/core/lib/cn'
import { IMAGE_ACCEPT, imageProblem, imageUrl } from '@/core/lib/images'
import { Button } from '@/ui/Button'
import { Face } from '@/ui/Face'

/**
 * A round photo with "Upload photo" / "Remove". `onPick` gets a checked file
 * (PNG, JPEG, WebP or GIF, up to 1 MB) and may upload it right away or keep
 * it for later; `pending` shows a picked-but-not-uploaded file.
 */
export function PhotoPicker({ name, photoId, pending, onPick, onRemove, busy, className }: {
  name: string
  photoId?: string | null
  pending?: File | null
  onPick: (file: File) => void | Promise<unknown>
  onRemove?: () => void | Promise<unknown>
  busy?: boolean
  className?: string
}) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  // a picked file shows right away (its object URL is freed when it changes)
  const preview = useMemo(() => (pending ? URL.createObjectURL(pending) : null), [pending])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const pick = async (file?: File) => {
    if (!file) return
    const problem = imageProblem(file)
    setError(problem)
    if (problem) return
    try {
      await onPick(file)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const has = !!(preview || photoId)

  return (
    <div className={cn('photo-picker', className)}>
      <button type="button" className="avatar photo-picker-face" onClick={() => input.current?.click()} disabled={busy} aria-label={t('image.upload')}>
        {preview ? <img className="face-img" src={preview} alt="" /> : photoId ? <img className="face-img" src={imageUrl(photoId)} alt="" /> : <Face name={name} />}
        <span className="photo-picker-cam" aria-hidden="true"><Camera size={14} /></span>
      </button>
      <div className="photo-picker-side">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => input.current?.click()} loading={busy}>
            <Camera size={14} /> {has ? t('image.change') : t('image.upload')}
          </Button>
          {has && onRemove && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={async () => { setError(null); try { await onRemove() } catch (e) { setError((e as Error).message) } }}>
              <Trash2 size={14} /> {t('image.remove')}
            </Button>
          )}
        </div>
        <span className={cn('photo-picker-hint', error && 'is-err')}>{error ?? t('image.hint')}</span>
      </div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}

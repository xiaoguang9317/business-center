import { t } from '@/core/i18n/strings'

/** Largest image the server accepts. */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024

export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'

/** URL of an uploaded image. */
export const imageUrl = (id: string) => `/api/images/${id}`

/** A reason the file can't be uploaded, in the UI language; null when it's fine. */
export function imageProblem(file: File): string | null {
  if (!IMAGE_ACCEPT.split(',').includes(file.type)) return t('image.badType')
  if (file.size > MAX_IMAGE_BYTES) return t('image.tooBig', { size: (file.size / 1024 / 1024).toFixed(1) })
  return null
}

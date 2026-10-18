import { imageUrl } from '@/core/lib/images'
import { initials } from '@/core/lib/format'

/**
 * What goes inside an avatar circle: the uploaded picture when there is one,
 * otherwise the initials. The circle itself (.avatar, .av …) is the caller's.
 */
export function Face({ name, photoId }: { name: string; photoId?: string | null }) {
  if (photoId) return <img className="face-img" src={imageUrl(photoId)} alt="" loading="lazy" draggable={false} />
  return <>{initials(name)}</>
}

import markUrl from '@/assets/brand/mark.webp'

/** The company mark as an image (sidebar, sign-in, lock screen). */
export function BrandIcon({ className }: { className?: string }) {
  return <img src={markUrl} alt="" className={className} draggable={false} />
}

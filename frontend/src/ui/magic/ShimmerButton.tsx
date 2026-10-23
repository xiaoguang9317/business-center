import { forwardRef, type ComponentPropsWithoutRef, type CSSProperties } from 'react'
import { cnm } from './utils'

export type ShimmerButtonProps = ComponentPropsWithoutRef<'button'> & {
  shimmerColor?: string
  shimmerSize?: string
  borderRadius?: string
  shimmerDuration?: string
  background?: string
}

/**
 * Magic UI "Shimmer Button": a light that runs around the button's edge,
 * with an inner glow on hover and press. Animations are in ui/magic/magic.css.
 */
export const ShimmerButton = forwardRef<HTMLButtonElement, ShimmerButtonProps>(function ShimmerButton(
  {
    shimmerColor = '#7DD3FC',
    shimmerSize = '0.06em',
    shimmerDuration = '3s',
    borderRadius = '12px',
    background = 'linear-gradient(135deg, #1D4ED8 0%, #2563EB 45%, #0891B2 100%)',
    className,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      style={{ '--spread': '90deg', '--shimmer-color': shimmerColor, '--radius': borderRadius, '--speed': shimmerDuration, '--cut': shimmerSize, '--bg': background } as CSSProperties}
      className={cnm(
        'shimmer-btn group relative z-0 flex cursor-pointer items-center justify-center gap-2 overflow-hidden [border-radius:var(--radius)] border border-white/10 px-6 py-3 font-semibold whitespace-nowrap text-white [background:var(--bg)]',
        'transform-gpu transition-transform duration-300 ease-in-out active:translate-y-px disabled:cursor-progress disabled:opacity-70',
        className,
      )}
      {...props}
    >
      {/* spark */}
      <div className="@container-[size] absolute inset-0 -z-30 overflow-visible blur-[2px]">
        <div className="magic-shimmer-slide absolute inset-0 aspect-[1] h-[100cqh] rounded-none [mask:none]">
          <div className="magic-spin-around absolute -inset-full w-auto [translate:0_0] rotate-0 [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))]" />
        </div>
      </div>
      {children}
      {/* highlight */}
      <div className="absolute inset-0 size-full [border-radius:var(--radius)] shadow-[inset_0_-8px_10px_#ffffff1f] transition-all duration-300 ease-in-out group-hover:shadow-[inset_0_-6px_10px_#ffffff3f] group-active:shadow-[inset_0_-10px_10px_#ffffff3f]" />
      {/* backdrop */}
      <div className="absolute inset-(--cut) -z-20 [border-radius:var(--radius)] [background:var(--bg)]" />
    </button>
  )
})

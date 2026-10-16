import { useId } from 'react'

/**
 * The company mark (sidebar, sign-in, lock screen): a gradient squircle with
 * 天 drawn in clean strokes — 一 on top, then 大 (a bar and two sweeping legs).
 * public/favicon.svg is the same drawing.
 */
export function BrandIcon({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7AA7FF" />
          <stop offset=".55" stopColor="#4F6BF0" />
          <stop offset="1" stopColor="#6D3FE0" />
        </linearGradient>
        <linearGradient id={`${id}-hi`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".32" />
          <stop offset=".55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id}-bg)`} />
      <rect width="64" height="64" rx="16" fill={`url(#${id}-hi)`} />
      <g fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 18.5h22" />
        <path d="M15.5 31h33" />
        <path d="M32 19v10.5c0 9-6 16.5-15.5 20" />
        <path d="M33.5 35c3 7 8 11.5 14.5 14.5" />
      </g>
    </svg>
  )
}

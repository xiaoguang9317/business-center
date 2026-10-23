import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Class joiner for the Magic UI components (ui/magic): like core/lib/cn, but
 * later Tailwind classes override earlier ones, as Magic UI expects.
 */
export const cnm = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

/** The palette the Magic UI pieces use here: electric blue → cyan, emerald for "good". */
export const MAGIC = {
  blue: '#3B82F6',
  cyan: '#22D3EE',
  sky: '#38BDF8',
  emerald: '#10B981',
  steel: '#94A3B8',
} as const

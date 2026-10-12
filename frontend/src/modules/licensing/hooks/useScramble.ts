import { useEffect, useState } from 'react'
import { scramble } from '@/modules/licensing/lib/code'

/**
 * Returns `target`, animating with a scramble each time it changes.
 * Pass null to show nothing (e.g. before a key exists).
 */
export function useScramble(target: string | null, duration = 900) {
  const [text, setText] = useState(target ?? '')
  useEffect(() => {
    if (target === null) return
    return scramble(target, setText, duration)
  }, [target, duration])
  return target === null ? '' : text
}

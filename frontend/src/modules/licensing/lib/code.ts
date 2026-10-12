// The XXXX-XXXX-XXXX-XXXX code format shared by payloads and license keys.
// Mirrors backend/internal/license: Crockford base32 (no I, L, O, U),
// with O read as 0 and I/L read as 1.

export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const CODE_LEN = 16
export const CODE_PLACEHOLDER = 'XXXX-XXXX-XXXX-XXXX'

export function cleanCode(raw: string) {
  return raw
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '')
    .replace(/U/g, '')
    .slice(0, CODE_LEN)
}

export const groupCode = (s: string) => (s.match(/.{1,4}/g) ?? []).join('-')
export const formatCode = (raw: string) => groupCode(cleanCode(raw))
export const isCompleteCode = (v: string) => cleanCode(v).length === CODE_LEN

export const randomChar = () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
export const randomCode = () => groupCode(Array.from({ length: CODE_LEN }, randomChar).join(''))

/**
 * Animates `final` into place: characters resolve left to right while the
 * rest flicker. Calls onFrame with each intermediate string; returns a cancel fn.
 */
export function scramble(final: string, onFrame: (s: string) => void, duration = 900): () => void {
  const target = final.replace(/-/g, '')
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || target.length !== CODE_LEN) {
    onFrame(final)
    return () => {}
  }
  const start = performance.now()
  let raf = 0
  const frame = (now: number) => {
    const t = Math.min((now - start) / duration, 1)
    let out = ''
    for (let i = 0; i < CODE_LEN; i++) {
      out += t * CODE_LEN > i + 8 * (1 - t) ? target[i] : randomChar()
      if (i % 4 === 3 && i < CODE_LEN - 1) out += '-'
    }
    onFrame(t < 1 ? out : final)
    if (t < 1) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(raf)
}

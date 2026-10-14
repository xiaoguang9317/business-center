import { t } from '@/core/i18n/strings'

/** Mirrors the server rule (auth.PasswordProblem): 8–72 bytes. Returns a hint or null. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return t('pw.min')
  if (new TextEncoder().encode(pw).length > 72) return t('pw.max')
  return null
}

/** A random 16-character password for admin-created accounts. */
export function generatePassword() {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const buf = crypto.getRandomValues(new Uint32Array(16))
  return Array.from(buf, (n) => chars[n % chars.length]).join('')
}

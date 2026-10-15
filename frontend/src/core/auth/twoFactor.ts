import { ApiError } from '@/core/api/client'

/** Server message for an expired/invalid 2FA ticket: the password step has to be repeated. */
const TICKET_EXPIRED = 'sign-in expired — enter your password again'

/** True when loginWith2FA failed because the ticket expired (go back to the password step). */
export function isTicketExpired(err: unknown) {
  return err instanceof ApiError && err.status === 401 && err.serverMessage === TICKET_EXPIRED
}

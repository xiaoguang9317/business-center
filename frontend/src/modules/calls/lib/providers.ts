import type { ConnectionProvider, Wants } from '@/modules/calls/types'

/** Product name shown for a calendar provider. */
export const providerName = (p: ConnectionProvider | undefined) => (p === 'microsoft' ? 'Outlook' : p === 'imap' ? 'IMAP' : 'Google')

/** Product name shown for a mailbox. */
export const mailProviderName = (p: ConnectionProvider | undefined) => (p === 'microsoft' ? 'Outlook' : p === 'imap' ? 'IMAP' : 'Gmail')

/** "your calendar", "your mailbox" or both — for texts that depend on what was asked for. */
export const wantsKey = (w: Wants) => (w.calendar && w.mail ? 'both' : w.mail ? 'mail' : 'calendar')

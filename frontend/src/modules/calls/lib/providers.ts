import type { Provider } from '@/modules/calls/types'

/** Product name shown for a calendar provider. */
export const providerName = (p: Provider | undefined) => (p === 'microsoft' ? 'Outlook' : 'Google')

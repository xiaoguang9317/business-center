import { t } from '@/modules/calls/i18n'
import type { InterviewStatus } from '@/modules/calls/types'

export const STATUSES: InterviewStatus[] = ['scheduled', 'completed', 'cancelled', 'no_show']

/** Status label in the current language (call at render time). */
export const statusLabel = (s: InterviewStatus) => (STATUSES.includes(s) ? t(`status.${s}`) : s)

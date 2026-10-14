import { t } from '@/modules/calls/i18n'

// Person colors: the validated 8-slot categorical palette (see calls.css for
// the light/dark steps). The server stores the slot index (0–7).
export const PERSON_SLOTS = 8

/** CSS color for a person slot; unlinked interviewers use the accent. */
export const personColor = (slot: number | null | undefined) =>
  slot === null || slot === undefined ? 'var(--accent)' : `var(--person-${((slot % PERSON_SLOTS) + PERSON_SLOTS) % PERSON_SLOTS})`

/** Color name of a person slot (for labels), in the current language. */
export const personColorName = (slot: number) => t(`color.${(((slot % PERSON_SLOTS) + PERSON_SLOTS) % PERSON_SLOTS) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`)

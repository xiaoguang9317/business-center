import { personSlot } from '@/core/lib/palette'
import { t } from '@/modules/calls/i18n'

// Person colors: the shared, validated 8-slot categorical palette (core/lib/palette.ts).
export { PERSON_SLOTS, personColor } from '@/core/lib/palette'

/** Color name of a person slot (for labels), in the current language. */
export const personColorName = (slot: number) => t(`color.${personSlot(slot) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`)

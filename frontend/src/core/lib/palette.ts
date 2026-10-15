// Person / profile colors: the validated 8-slot categorical palette, shared by
// the modules (light and dark steps live in styles/theme.css as --person-0…7).
// The server stores the slot index (0–7); hues are assigned in this fixed order.
export const PERSON_SLOTS = 8

/** Normalizes any integer to a slot 0–7. */
export const personSlot = (slot: number) => ((slot % PERSON_SLOTS) + PERSON_SLOTS) % PERSON_SLOTS

/** CSS color for a person slot; no slot (e.g. unlinked) uses the accent. */
export const personColor = (slot: number | null | undefined) =>
  slot === null || slot === undefined ? 'var(--accent)' : `var(--person-${personSlot(slot)})`

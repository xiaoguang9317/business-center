// Person colors: the validated 8-slot categorical palette (see calls.css for
// the light/dark steps). The server stores the slot index (0–7).
export const PERSON_SLOTS = 8

/** CSS color for a person slot; unlinked interviewers use the accent. */
export const personColor = (slot: number | null | undefined) =>
  slot === null || slot === undefined ? 'var(--accent)' : `var(--person-${((slot % PERSON_SLOTS) + PERSON_SLOTS) % PERSON_SLOTS})`

export const PERSON_NAMES = ['Blue', 'Orange', 'Aqua', 'Yellow', 'Magenta', 'Green', 'Violet', 'Red']

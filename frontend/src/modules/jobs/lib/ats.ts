/** Strong / fair / weak, for an ATS score (shown with the number, never color alone). */
export function atsBand(score: number): 'strong' | 'fair' | 'weak' {
  return score >= 80 ? 'strong' : score >= 60 ? 'fair' : 'weak'
}

/** Reads an ATS input: "" → null, otherwise a whole number 0–100 (undefined = invalid). */
export function parseAts(v: string): number | null | undefined {
  if (v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : undefined
}

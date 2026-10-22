/** Small helpers shared by the hand-drawn SVG charts (KPI sparklines, module charts). */

/**
 * A smooth line through the points (monotone cubic, like d3.curveMonotoneX):
 * curves between points but never overshoots — no dips below zero, no fake peaks.
 */
export function smoothPath(pts: readonly (readonly [number, number])[]): string {
  const n = pts.length
  if (n === 0) return ''
  const f = (v: number) => v.toFixed(1)
  if (n < 3) return pts.map(([px, py], i) => `${i ? 'L' : 'M'}${f(px)},${f(py)}`).join(' ')
  // secant slopes, then tangents that keep each segment monotone
  const dx: number[] = [], m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0]
    m[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0
  }
  const tan: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) tan[i] = 0
    else {
      const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1]
      tan[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i])
    }
  }
  tan[n - 1] = m[n - 2]
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3
    d += ` C${f(x0 + h)},${f(y0 + tan[i] * h)} ${f(x1 - h)},${f(y1 - tan[i + 1] * h)} ${f(x1)},${f(y1)}`
  }
  return d
}

/** A straight line through the points (no curves): each day joined to the next. */
export function straightPath(pts: readonly (readonly [number, number])[]): string {
  const f = (v: number) => v.toFixed(1)
  return pts.map(([px, py], i) => `${i ? 'L' : 'M'}${f(px)},${f(py)}`).join(' ')
}

/** The area under a line path, closed along the baseline (for the soft wash under each line). */
export function areaPath(line: string, x0: number, x1: number, base: number): string {
  if (!line) return ''
  const f = (v: number) => v.toFixed(1)
  return `${line} L${f(x1)},${f(base)} L${f(x0)},${f(base)} Z`
}

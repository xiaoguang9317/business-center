import { useLayoutEffect, type RefObject } from 'react'

/**
 * Page motion: parts of a page animate in when they come into view.
 *
 * - What's on screen when the page opens enters right away, in a cascade.
 * - What's below the fold waits, invisible, and enters as it's scrolled to.
 * - Content that arrives just after opening (data replacing a skeleton)
 *   follows the same rules; after that, content that changes while on screen
 *   (a ticket moved to another column) simply appears.
 *
 * The state lives in a data-pm attribute ("wait" / "in", cleared afterwards);
 * the animations themselves are in styles/page-motion.css.
 */

/** What reveals: page sections, cards, table and list rows, charts. */
const TARGETS = [
  '.page > :not(.page-head)',
  '.page .card',
  '.page .tk-col',
  '.page .t tbody > tr',
  '.page .card :is(ul, ol) > li',
  '.page :is(.lchart, .chart, .jbars, .donut, .tk-progress)',
]
  .map((s) => `${s}:not(.skeleton)`)
  .join(', ')

const OPENING_MS = 2500 // content that appears on screen this soon after opening still animates
const STEP_MS = 45 // cascade between parts revealed together
const MAX_DELAY_MS = 650
const CLEAR_MS = 2200 // longest animation (chart lines) after its delay

// a part counts as in view once it's this far above the bottom edge (same line for both checks)
const EDGE = 0.06
const inView = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.bottom > 0 && r.top < window.innerHeight * (1 - EDGE) && r.width > 0
}

export function usePageMotion(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const opened = performance.now()
    const known = new WeakSet<Element>()
    const timers = new Set<number>()
    let batch: HTMLElement[] = []
    let frame = 0

    // reveal everything queued in this frame, in page order, as one cascade
    const flush = () => {
      frame = 0
      batch.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      batch.forEach((el, i) => {
        const delay = Math.min(i * STEP_MS, MAX_DELAY_MS)
        el.style.setProperty('--pm-d', `${delay}ms`)
        el.dataset.pm = 'in'
        const id = window.setTimeout(() => {
          timers.delete(id)
          delete el.dataset.pm
          el.style.removeProperty('--pm-d')
        }, delay + CLEAR_MS)
        timers.add(id)
      })
      batch = []
    }
    const reveal = (el: HTMLElement) => {
      batch.push(el)
      if (!frame) frame = requestAnimationFrame(flush)
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          io.unobserve(e.target)
          if ((e.target as HTMLElement).dataset.pm === 'wait') reveal(e.target as HTMLElement)
        }
      },
      { rootMargin: `0px 0px -${EDGE * 100}% 0px` },
    )

    const register = (el: HTMLElement) => {
      if (known.has(el)) return
      known.add(el)
      if (inView(el)) {
        // on screen: enter now — but only while the page is opening
        if (performance.now() - opened < OPENING_MS) {
          el.dataset.pm = 'wait'
          reveal(el)
        }
      } else {
        el.dataset.pm = 'wait'
        io.observe(el)
      }
    }
    const scan = (node: Element) => {
      if (node.matches(TARGETS)) register(node as HTMLElement)
      node.querySelectorAll<HTMLElement>(TARGETS).forEach(register)
    }

    scan(root)
    // runs before paint (microtask), so nothing below the fold flashes in first
    const mo = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach((n) => n instanceof Element && scan(n))
    })
    mo.observe(root, { childList: true, subtree: true })

    return () => {
      mo.disconnect()
      io.disconnect()
      cancelAnimationFrame(frame)
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [ref])
}

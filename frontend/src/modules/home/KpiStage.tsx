import { ChevronLeft, ChevronRight, Pause } from 'lucide-react'
import { useState, type ComponentType, type CSSProperties, type MouseEvent } from 'react'
import { cn } from '@/core/lib/cn'
import { useT } from './i18n'

const SLIDE_MS = 5000

/**
 * The home page's numbers as a stage: one big featured block (about four
 * tiles in size) that moves on to the next number every 5 seconds — the
 * timer stops while the pointer is over it — and, beside it, every block
 * small; clicking one features it. The timer is the progress bar's own CSS
 * animation (its end moves the slide on), so a pause holds exactly where it
 * was and resumes from there.
 */
export function KpiStage({ widgets }: { widgets: { id: string; component: ComponentType }[] }) {
  const t = useT()
  const [at, setAt] = useState(0)
  const [hold, setHold] = useState(false)
  const n = widgets.length
  const i = Math.min(at, n - 1)
  const go = (k: number) => setAt(((k % n) + n) % n)
  const Featured = widgets[i].component

  // a click on a small block features it instead of following its link
  const pick = (k: number) => (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    go(k)
  }

  return (
    <div className="kpi-stage">
      <div
        className={cn('kpi-feature', hold && 'is-held')}
        onPointerEnter={() => setHold(true)}
        onPointerLeave={() => setHold(false)}
        onFocus={() => setHold(true)}
        onBlur={() => setHold(false)}
        aria-roledescription="carousel"
        aria-label={t('stage.label')}
      >
        <div key={widgets[i].id} className="kpi-feature-slide" aria-live={hold ? 'off' : 'polite'}>
          <Featured />
        </div>
        {n > 1 && (
          <div className="kpi-feature-bar">
            <button type="button" className="kpi-nav" onClick={() => go(i - 1)} aria-label={t('stage.prev')}><ChevronLeft size={16} /></button>
            <div className="kpi-dots" role="tablist" aria-label={t('stage.label')}>
              {widgets.map((w, k) => (
                <button
                  key={w.id}
                  type="button"
                  role="tab"
                  aria-selected={k === i}
                  aria-label={t('stage.goTo', { n: k + 1, total: n })}
                  className={cn('kpi-dot', k === i && 'on')}
                  onClick={() => go(k)}
                >
                  {/* the active dot is the timer: its fill running out moves the slide on */}
                  {k === i && <span key={w.id} className="kpi-dot-fill" style={{ '--slide': `${SLIDE_MS}ms` } as CSSProperties} onAnimationEnd={() => go(i + 1)} />}
                </button>
              ))}
            </div>
            <span className="kpi-count">{hold ? <Pause size={12} aria-label={t('stage.paused')} /> : null}{i + 1} / {n}</span>
            <button type="button" className="kpi-nav" onClick={() => go(i + 1)} aria-label={t('stage.next')}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>

      <div className="kpi-rail" aria-label={t('stage.all')}>
        {widgets.map((w, k) => (
          <div key={w.id} className={cn('kpi-rail-item', k === i && 'on')} onClickCapture={pick(k)} aria-current={k === i || undefined}>
            <w.component />
          </div>
        ))}
      </div>
    </div>
  )
}

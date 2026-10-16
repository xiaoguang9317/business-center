import { CalendarDays, CalendarRange, Sun, Target, type LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { useT } from '@/modules/tickets/i18n'
import { PERIODS, periodLabel } from '@/modules/tickets/lib/period'
import type { Period, Summary } from '@/modules/tickets/types'

const ICONS: Record<Period, LucideIcon> = { day: Sun, week: CalendarRange, month: CalendarDays, year: Target }

/** Today / this week / this month / this year at a glance; picking one opens it. */
export function PeriodCards({ summary, active, onPick }: { summary: Summary; active: Period | null; onPick: (p: Period) => void }) {
  const t = useT()
  return (
    <div className="tk-periods">
      {PERIODS.map((p) => {
        const s = summary[p]
        const pct = s.total ? Math.round((s.done / s.total) * 100) : 0
        const Icon = ICONS[p]
        return (
          <button key={p} type="button" className={cn('card tk-period', `is-${p}`, active === p && 'on')} aria-pressed={active === p} onClick={() => onPick(p)}>
            <span className="tk-ring" style={{ '--p': pct } as CSSProperties} aria-hidden="true">
              <Icon size={17} />
            </span>
            <span className="tk-period-body">
              <span className="tk-period-name"><span className="tk-pn">{t(`period.${p}`)} · </span>{periodLabel(p, s.start)}</span>
              <b>{s.total ? t('card.done', { done: s.done, total: s.total }) : t('card.none')}</b>
              <span className="tk-period-hint">{s.total ? t('card.hint', { pct, doing: s.doing }) : t('card.noneHint')}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

import { useT } from '@/modules/jobs/i18n'
import { ISO, MAX_SPAN, addDays, type useDateRange } from '@/modules/jobs/lib/dateRange'

/** From – To date inputs for useDateRange. */
export function DateRangeInputs({ range }: { range: ReturnType<typeof useDateRange> }) {
  const t = useT()
  const { from, to, today, setRange } = range
  return (
    <div className="jhour-dates">
      <label>
        <span>{t('hourly.from')}</span>
        <input
          type="date"
          className="input"
          value={from}
          min={addDays(to, -MAX_SPAN)}
          max={to}
          onChange={(e) => {
            const v = e.target.value
            if (ISO.test(v) && v <= to && v >= addDays(to, -MAX_SPAN)) setRange(v, to)
          }}
        />
      </label>
      <span className="sep" aria-hidden="true">–</span>
      <label>
        <span>{t('hourly.to')}</span>
        <input
          type="date"
          className="input"
          value={to}
          min={from}
          max={today}
          onChange={(e) => {
            const v = e.target.value
            if (!ISO.test(v) || v < from || v > today) return
            // keep the span within a year by pulling the start along
            setRange(v > addDays(from, MAX_SPAN) ? addDays(v, -MAX_SPAN) : from, v)
          }}
        />
      </label>
    </div>
  )
}

export type Period = 'day' | 'week' | 'month' | 'year'
export type Status = 'todo' | 'doing' | 'done'
export type Priority = 'low' | 'medium' | 'high'

/** A task or goal planned for one period (period_start = its first day). */
export type Ticket = {
  id: string
  period: Period
  period_start: string // YYYY-MM-DD
  title: string
  notes: string
  status: Status
  priority: Priority
  tag: string
  done_at: string | null
  created_at: string
  /** attached images (imageUrl), in order */
  image_ids: string[]
}

export type TicketInput = Pick<Ticket, 'period' | 'period_start' | 'title' | 'notes' | 'status' | 'priority' | 'tag'>

export type PeriodList = { period: Period; start: string; tickets: Ticket[] }

export type PeriodCounts = { start: string; total: number; doing: number; done: number; previous_open: number }
export type Summary = Record<Period, PeriodCounts>

/** Something you spend time on, with an optional daily goal. */
export type Category = {
  id: string
  name: string
  icon: string // a key of lib/icons
  color: number // palette slot 0–7
  daily_goal_minutes: number // 0 = no goal
  position: number
  archived: boolean
  entries: number // time entries that use it
}

export type CategoryInput = Pick<Category, 'name' | 'icon' | 'color' | 'daily_goal_minutes' | 'archived'>

/** A timer run or time added by hand; ended_at null = the timer is running. */
export type Entry = {
  id: string
  category_id: string
  started_at: string
  ended_at: string | null
  note: string
}

export type EntryInput = Omit<Entry, 'id'>

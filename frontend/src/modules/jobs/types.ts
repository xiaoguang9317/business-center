export type Provider = 'google' | 'microsoft' | 'imap'
export type Stage = 'applied' | 'interview' | 'rejected' | 'offer'

/** A connected mailbox from the Call Manager, offered in the profile form. */
export type Mailbox = {
  id: string
  person: string
  email: string
  provider: Provider
  status: string
  /** the profile it already belongs to ("" = free) */
  profile_id: string
}

export type ProfileMailbox = {
  id: string
  email: string
  provider: Provider
  status: 'active' | 'error' | 'disconnected'
  last_synced_at: string | null
  last_error: string
}

export type Profile = {
  id: string
  full_name: string
  location: string
  role: string
  color: number
  notes: string
  mailboxes: ProfileMailbox[]
  /** all time */
  applied: number
  applied_30: number
  interview: number
  rejected: number
  offer: number
  created_at: string
}

export type ProfileInput = {
  full_name: string
  location: string
  role: string
  notes: string
  color?: number
  mailbox_ids: string[]
}

export type Application = {
  id: string
  profile_id: string
  profile_name: string
  color: number
  stage: Stage
  company: string
  title: string
  source: string
  occurred_at: string
  /** set when found in a mailbox */
  connection_id: string | null
  message_id: string | null
  subject: string
  from: string
  created_at: string
}

export type ApplicationInput = {
  profile_id: string
  stage?: Stage
  company: string
  title: string
  source?: string
  occurred_at?: string
}

export type ApplicationPage = { items: Application[]; total: number }

export type SyncError = { profile_id: string; mailbox_id: string; email: string; message: string }
export type SyncResult = { mailboxes: number; scanned: number; added: number; errors: SyncError[] | null }

export type StageTotals = { applied: number; interview: number; rejected: number; offer: number }

export type Series = {
  profile_id: string
  full_name: string
  color: number
  /** per day, aligned with Stats.dates */
  applied: number[]
  totals: StageTotals
}

export type Stats = {
  days: number
  dates: string[]
  series: Series[]
  totals: StageTotals & { today: number; week: number }
  mailboxes: number
  failing_mailboxes: number
  last_synced_at: string | null
}

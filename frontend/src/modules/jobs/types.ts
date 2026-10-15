export type Provider = 'google' | 'microsoft' | 'imap'
export type Stage = 'applied' | 'interview' | 'tech' | 'final' | 'offer' | 'rejected'
export type StageCounts = Record<Stage, number>

/** Where an application came from: a job board, an ATS, another site, a manual entry or (older) an email. */
export type SourceKind = 'board' | 'ats' | 'other' | 'manual' | 'mail'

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

/** Informational only: the mailboxes linked to a profile. */
export type ProfileMailbox = {
  id: string
  email: string
  provider: Provider
  status: 'active' | 'error' | 'disconnected'
}

/** The profile's browser-extension key (the key itself is shown only once, when created). */
export type ExtensionKey = { created_at: string; last_used_at: string | null }

export type Profile = {
  id: string
  full_name: string
  location: string
  role: string
  color: number
  notes: string
  mailboxes: ProfileMailbox[]
  /** applications, all time */
  total: number
  /** applications in the last 30 days */
  last_30: number
  /** current stage → count, all time */
  stages: StageCounts
  extension: ExtensionKey | null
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

export type NewExtensionKey = { key: string; server: string }

export type Application = {
  id: string
  profile_id: string
  profile_name: string
  color: number
  stage: Stage
  company: string
  title: string
  source: string
  source_kind: SourceKind
  /** the job page, when recorded by the extension */
  url: string
  domain: string
  /** domain ending (".io"), set for "Other" sources */
  tld: string
  occurred_at: string
  /** older, mail-detected entries */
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

export type Series = {
  profile_id: string
  full_name: string
  color: number
  /** applications per day (by applied date), aligned with Stats.dates */
  applied: number[]
  total: number
  /** current stage of the period's applications */
  stages: StageCounts
}

export type SourceCount = { name: string; kind: SourceKind; tld: string; count: number }

export type Stats = {
  days: number
  dates: string[]
  series: Series[]
  totals: { total: number; today: number; week: number; stages: StageCounts }
  /** sorted by count */
  sources: SourceCount[]
}

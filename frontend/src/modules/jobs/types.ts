export type Provider = 'google' | 'microsoft' | 'imap'
export type Stage = 'applied' | 'interview' | 'tech' | 'final' | 'offer' | 'rejected'
export type StageCounts = Record<Stage, number>

/** Where a rejected application was turned down: application review, intro interview, technical interview, final round. */
export type RejectedStep = 'application' | 'intro' | 'tech' | 'final'

/**
 * Whether the resume matched the job's industry: through the most recent
 * company, through another company, or not at all. The industry names are
 * earlier choices, still shown where set.
 */
export type Industry =
  | 'matched_recent' | 'matched_other' | 'not_matched'
  | 'software' | 'fintech' | 'ecommerce' | 'data_ai' | 'cloud' | 'cybersecurity' | 'healthcare' | 'gaming'
  | 'education' | 'media' | 'telecom' | 'consulting' | 'manufacturing' | 'logistics' | 'energy' | 'government' | 'other'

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

/** Where a profile is located ("" = not set yet, from before regions existed). */
export type Region = 'US' | 'EU' | 'ASIA' | 'LATAM'

export type Profile = {
  id: string
  /** the candidate's photo (imageUrl), null = initials */
  photo_id: string | null
  full_name: string
  location: Region | ''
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
  location: Region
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
  /** the applied instant (RFC 3339) */
  occurred_at: string
  /** zone it was applied in: "America/Chicago" or a fixed offset "UTC-05:00" */
  applied_tz: string
  /** the applied time in that zone, "YYYY-MM-DD HH:mm:ss" */
  applied_at: string
  /** "-05:00" */
  applied_offset: string
  /** older, mail-detected entries */
  subject: string
  from: string
  created_at: string
  /** where a rejected application was turned down (null: not rejected, or not recorded) */
  rejected_step: RejectedStep | null
  /** the resume's ATS score, 0–100 */
  ats_score: number | null
  /** matched industry ("" = not set) */
  industry: Industry | ''
  /** rejected automatically after two weeks without a response */
  auto_rejected: boolean
}

/** One step in an application's history. */
export type AppEvent = {
  from_stage: Stage | null
  to_stage: Stage
  rejected_step: RejectedStep | null
  at: string
  /** who changed it ("" = the browser extension or unknown) */
  by: string
  /** rejected automatically (no response for two weeks) */
  auto: boolean
}

export type ApplicationInput = {
  profile_id: string
  stage?: Stage
  company: string
  title: string
  source?: string
  occurred_at?: string
  /** zone the time belongs to */
  timezone?: string
  rejected_step?: RejectedStep | null
  ats_score?: number | null
  industry?: Industry | ''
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

export type SourceCount = {
  name: string
  kind: SourceKind
  tld: string
  count: number
  /** now at an interview, technical or final round, or an offer */
  interviewed: number
  /** now rejected (by the company, or automatically for no response) */
  rejected: number
}

/**
 * Resume-match numbers for one industry-match answer ("matched_recent",
 * "matched_other", "not_matched", "" = not set, or an earlier industry name).
 */
export type MatchGroup = { match: string; count: number; scored: number; score_sum: number }

export type Stats = {
  days: number
  dates: string[]
  series: Series[]
  totals: { total: number; today: number; week: number; stages: StageCounts }
  /** sorted by count */
  sources: SourceCount[]
  /** applications with an ATS score or industry match, by match answer */
  matches: MatchGroup[]
  /** rejected applications per profile and step ("" = not recorded) */
  rejected_steps: { profile_id: string; step: RejectedStep | '' | 'no_response'; count: number }[]
}

/** The three lines of the hourly chart; each is placed at the hour the application was made. */
export type HourlyLineKey = 'applied' | 'interviewed' | 'rejected'

export type HourlyLine = {
  /** applications per local hour 0–23 over the whole range */
  sum: number[]
  /** sum ÷ days */
  avg: number[]
  total: number
}

export type HourlyStats = {
  from: string
  to: string
  days: number
  /** "" = all regions (hours in the viewer's zone) */
  region: Region | ''
  /** IANA zone the hours are in */
  tz: string
  /** "EDT", "CST"; Go prints a numeric "-03" where the zone has no letters */
  tz_abbr: string
  /** "-04:00" */
  utc_offset: string
  avg_per_day: number
  lines: Record<HourlyLineKey, HourlyLine>
}

/** Time from applying to the first answer, for some applications (hours; null when there are none). */
export type ResponseGroup = { count: number; avg_hours: number | null; median_hours: number | null }

export type RegionResponse = {
  region: Region
  /** the zone the region's dates are read in (as the hourly chart) */
  tz: string
  tz_abbr: string
  utc_offset: string
  applications: number
  /** the first answer: an interview stage or a rejection, changed by hand */
  answered: ResponseGroup
  interview: ResponseGroup
  rejection: ResponseGroup
  /** rejected automatically after two weeks without an answer */
  no_response: number
  /** no answer yet */
  waiting: number
  /** answered before stage history was kept: no answer date */
  undated: number
}

export type ResponseTimes = { from: string; to: string; days: number; regions: RegionResponse[] }

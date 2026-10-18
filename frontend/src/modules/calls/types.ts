// Call Manager API shapes (backend/internal/modules/calls).

/** OAuth sign-in providers (calendar and/or mail). */
export type Provider = 'google' | 'microsoft'

/** Where a connection comes from: an OAuth provider or an IMAP mailbox. */
export type ConnectionProvider = Provider | 'imap'

export type Connection = {
  id: string
  /** the person's photo (imageUrl), null = initials */
  photo_id: string | null
  provider: ConnectionProvider
  person_name: string
  email: string
  /** the calendar is shared (false: mailbox only) */
  calendar: boolean
  /** read-only mail access (Gmail, Outlook or IMAP) */
  mail: boolean
  /** IMAP "host:port", otherwise "" */
  server: string
  color: number
  status: 'active' | 'error'
  last_error: string
  last_synced_at: string | null
  connected_at: string
}

export type Invite = {
  id: string
  person_name: string
  email_hint: string
  created_at: string
  expires_at: string
  used_at: string | null
  created_by: string
  want_calendar: boolean
  want_mail: boolean
  url: string
}

export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show'

export type Interview = {
  id: string
  title: string
  candidate_name: string
  candidate_email: string
  connection_id: string | null
  interviewer_name: string
  color: number | null
  starts_at: string
  ends_at: string
  location: string
  status: InterviewStatus
  notes: string
  created_by: string
  created_at: string
  updated_at: string
}

export type InterviewInput = {
  title?: string
  candidate_name?: string
  candidate_email?: string
  connection_id?: string // "" clears
  interviewer_name?: string
  starts_at?: string
  ends_at?: string
  location?: string
  status?: InterviewStatus
  notes?: string
}

export type ScheduleEvent = {
  id: string
  kind: 'calendar' | 'interview'
  connection_id: string | null
  person: string
  color: number | null
  title: string
  start: string
  end: string
  all_day: boolean
  location: string
  meeting_url: string
  link: string
  busy: boolean
  provider?: Provider
  interview_id?: string
  status?: InterviewStatus
  candidate?: string
}

export type SyncError = { connection_id: string; person: string; message: string }

export type Schedule = { events: ScheduleEvent[]; errors: SyncError[]; google_configured: boolean }

export type CallsConfig = {
  providers: Record<Provider, boolean>
  google_configured: boolean
  google_redirect_url: string
  microsoft_redirect_url: string
  app_url: string
}

export type CallsStats = {
  today: number
  this_week: number
  connections: number
  failing_connections: number
  upcoming: Interview[]
  /** timed, busy events in connected calendars today / in the next 7 days (each counts as an interview) */
  meetings_today: number
  meetings_week: number
  /** next interviews and calendar events, soonest first */
  agenda: ScheduleEvent[]
  /** today's count per connected person, most first */
  people_today: PersonCount[]
}

export type PersonCount = { connection_id: string; person: string; color: number; count: number }

export type InviteInfo = {
  status: 'valid' | 'expired' | 'used' | 'not_found'
  providers: Record<Provider, boolean>
  google_configured: boolean
  want_calendar?: boolean
  want_mail?: boolean
  person_name?: string
  email_hint?: string
  invited_by?: string
  expires_at?: string
}

export type MailSummary = {
  id: string
  thread_id: string
  from: string
  to: string
  subject: string
  snippet: string
  date: string
  unread: boolean
  attachments: boolean
}

export type MailMessage = Omit<MailSummary, 'attachments'> & {
  cc: string
  text: string
  html: string
  attachment_names: string[]
}

export type MailPage = { messages: MailSummary[]; next_page: string }

/** One OAuth app as the Integrations page sees it (the secret itself is never sent back). */
export type ProviderSettings = {
  source: 'database' | 'env' | 'none'
  enabled: boolean
  client_id: string
  /** e.g. "••••abcd", or "" when there is no secret */
  secret_hint: string
  redirect_url: string
  /** Microsoft only */
  tenant?: string
  updated_at: string | null
  updated_by: string
}

export type IntegrationSettings = { app_url: string } & Record<Provider, ProviderSettings>

export type ProviderSettingsInput = { client_id: string; client_secret: string; tenant?: string }

export type ImapSecurity = 'tls' | 'starttls'

/** How to sign in to an IMAP mailbox. */
export type ImapLogin = {
  email?: string
  host: string
  port: number
  security: ImapSecurity
  username: string
  password: string
}

/** What an invite or a sign-in asks for. */
export type Wants = { calendar: boolean; mail: boolean }

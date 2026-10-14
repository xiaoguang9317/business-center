-- Settings stored in the database (encrypted), edited from the UI instead of
-- .env, and mailboxes from any provider: Gmail, Outlook (Microsoft Graph) or
-- any IMAP server (QQ, 163, company mail…), with or without a calendar.

-- One row per settings group, e.g. 'calls.google'. value is AES-GCM sealed JSON.
CREATE TABLE app_settings (
    key        text PRIMARY KEY,
    value      bytea NOT NULL,
    updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE calendar_connections DROP CONSTRAINT IF EXISTS calendar_connections_provider_check;
ALTER TABLE calendar_connections ADD CONSTRAINT calendar_connections_provider_check
    CHECK (provider IN ('google', 'microsoft', 'imap'));
-- sealed secret: the OAuth refresh token, or the IMAP login (JSON) for 'imap'
ALTER TABLE calendar_connections RENAME COLUMN refresh_token TO credentials;
-- false for mailbox-only connections (IMAP, or a mail-only Google/Microsoft grant)
ALTER TABLE calendar_connections ADD COLUMN calendar boolean NOT NULL DEFAULT true;
-- shown in the UI for IMAP mailboxes, e.g. "imap.qq.com:993"
ALTER TABLE calendar_connections ADD COLUMN server text NOT NULL DEFAULT '';

-- what an invite asks for: calendar, mail, or both
ALTER TABLE calendar_invites ADD COLUMN want_calendar boolean NOT NULL DEFAULT true;

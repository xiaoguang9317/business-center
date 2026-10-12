-- Call Manager: Microsoft (Outlook) calendars next to Google, and optional
-- read-only Gmail access per connection.

ALTER TABLE calendar_connections ADD COLUMN provider text NOT NULL DEFAULT 'google'
    CHECK (provider IN ('google', 'microsoft'));
ALTER TABLE calendar_connections RENAME COLUMN google_sub TO account_id;
ALTER TABLE calendar_connections DROP CONSTRAINT IF EXISTS calendar_connections_google_sub_key;
ALTER TABLE calendar_connections ADD CONSTRAINT calendar_connections_account_key UNIQUE (provider, account_id);
-- true when the person also granted read-only mail access (Gmail)
ALTER TABLE calendar_connections ADD COLUMN mail boolean NOT NULL DEFAULT false;

-- what an invite asks for, and which provider the person picked
ALTER TABLE calendar_invites ADD COLUMN want_mail boolean NOT NULL DEFAULT false;
ALTER TABLE calendar_invites ADD COLUMN oauth_provider text;

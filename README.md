# Business Center

A modular business workspace: one sign-in, role-based access, and apps (modules) that plug into a shared shell.

**Installed modules**

| Module | What it does |
|---|---|
| **Call Manager** | Connect people's Google or Outlook calendars and, optionally, read-only Gmail (OAuth), see everyone's schedule, schedule interviews with live conflict checks |
| **Licensing** | Issue, verify and revoke Ed25519-signed license keys (`XXXX-XXXX-XXXX-XXXX`) |
| **Users & Access** | Users, roles, permissions, self-registration, password management |

**Stack:** Go 1.26 · PostgreSQL · JWT · Ed25519 · React 19 + TypeScript · Vite · TanStack Query · Tailwind CSS v4

For the project structure and how to add a module, see **[ARCHITECTURE.md](ARCHITECTURE.md)**.

## Quick start

```powershell
# 1. database (use -p 5433 if your PostgreSQL listens there)
createdb -U postgres -p 5433 license_key

# 2. backend config
cd backend
Copy-Item .env.example .env      # set DATABASE_URL (password + port) and JWT_SECRET

# 3. frontend packages
cd ..\frontend
npm install
```

### Development (two terminals)

```powershell
# terminal 1: API on :8080
cd backend
go run ./cmd/server

# terminal 2: UI with hot reload
cd frontend
npm run dev                      # → http://127.0.0.1:5173
```

### Production (single binary)

```powershell
cd frontend
npm run build                    # builds into backend/web/dist

cd ..\backend
go build -o server.exe ./cmd/server
.\server.exe                     # UI + API on http://localhost:8080
```

You can also run everything with Docker: `docker compose up --build`.

### Backend on Vercel

Vercel runs the Go server from `backend/cmd/server` (Root Directory **`backend`**, framework preset **Go**). Its disk is read-only and not kept, so:

1. **Database:** use a hosted PostgreSQL (e.g. Neon from the Vercel Marketplace) and set `DATABASE_URL` (with `sslmode=require`). Migrations run on start.
2. **Keys as environment variables** — the server refuses to start on Vercel without them:
   - `SECRET_KEY` = the contents of `backend/data/secret.key` (encrypts stored tokens, IMAP logins and integration settings)
   - `SIGNING_KEY` = the contents of `backend/data/ed25519.seed` (signs licenses — keep the same one or issued keys stop verifying)
   - `JWT_SECRET` = any long random string
3. `APP_URL` = the address people open (the frontend project's URL), `TRUST_PROXY=true`, and `ADMIN_PASSWORD` if the database is new.
4. The server listens on `$PORT` automatically. `backend/web/dist` only holds `.gitkeep` in git, so this deployment serves the API; the UI comes from the frontend project below.

### Frontend on Vercel, backend elsewhere

Vercel serves the React app; the Go server and PostgreSQL run on a host that keeps a process running (Render, Railway, Fly.io, a VPS).

1. Deploy the backend and note its URL, e.g. `https://bc-api.onrender.com`.
2. In `frontend/vercel.json`, replace `YOUR-BACKEND-HOST` with that host. Vercel forwards `/api/*` to it, so the browser only ever talks to the Vercel domain (no CORS).
3. In Vercel, import the repo and set **Root Directory** to `frontend`. The build writes to `frontend/dist` automatically when `VERCEL=1`.
4. On the backend, set `APP_URL=https://<your-app>.vercel.app` and `TRUST_PROXY=true`.
5. Update the Google and Microsoft redirect URIs to `https://<your-app>.vercel.app/api/calls/oauth/callback` and `.../api/calls/oauth/microsoft/callback`.

## Accounts & access

- **First start:** if there are no users, the admin account **`guang` / `weilechenggong`** is created automatically. Change it with `ADMIN_USERNAME` / `ADMIN_PASSWORD`.
- **Built-in roles:**
  - `admin` has every permission and can't be edited or deleted.
  - `user` is the default for new accounts. It can view the dashboard and verify licenses, and its permissions are editable.
- **Custom roles:** admins create these under **Users & Access → Roles** by picking permissions. A user can hold several roles and gets all of their permissions combined.
- **Registration:** the sign-in page has **Create an account**. New accounts get only the `user` role. Turn it off with `ALLOW_REGISTRATION=false`.
- **Passwords:** everyone can change their own under **Account**, which signs out their other sessions. Admins can reset passwords, disable accounts and delete users.
- **Two-factor authentication (2FA):** anyone can turn it on under **Account** with an authenticator app (Google Authenticator, Microsoft Authenticator, 腾讯身份验证器…).
  - Setup: confirm the password, scan the QR code, enter a code. You get **10 one-time recovery codes** — store them safely.
  - Sign-in and the lock screen then ask for the 6-digit code after the password; a recovery code works instead. Each code works once (no replay), and attempts are rate-limited.
  - Turning it on signs out your other sessions. Turning it off needs the password and a code.
  - Lost phone: an admin uses **Reset 2FA** on the user (Users page); they're signed out and can sign in with just their password.
  - Secrets are stored encrypted with `SECRET_KEY`; recovery codes only as hashes.
- **Sessions:** every sign-in is a session (device, IP, last activity). See and sign out your own under **Account → Active sessions**; admins see everyone's under **Users & Access → Sessions** and can sign out one session or a user everywhere. Signing out takes effect immediately, and **Sign out** ends the session on the server too.
- **Lock screen:** after 5 idle minutes the screen locks; unlocking needs only the password (the session is still valid, so no 2FA code).
- **Safety rules:**
  - You can't disable or delete yourself.
  - The last active admin can't lose the admin role.
  - Role changes apply immediately, with no new sign-in needed.

## UI features

- **Home:** greeting, quick actions, KPIs from every module you can use, an app launcher, and activity.
- **Command palette (`Ctrl K`):** jump to any page or run an action. It only lists what your roles allow.
- **Sidebar:** grouped by module, collapsible to icons; on mobile it becomes a slide-out drawer.
- **Themes:** light and dark, from the user menu or the palette.
- **Screen lock:** lock the screen from the user menu or the command palette; it asks for your password to unlock (it doesn't lock by itself). Unsaved work stays open underneath, and reloading doesn't unlock it.
- **Shortcuts:** `Ctrl K` palette · `/` focus search · `Esc` close dialogs.

## Call Manager

**What it does**
- **Calendars:** you invite a person with a link. They sign in with Google once and approve **read-only** access to their primary calendar. Business Center can never create, change or delete their events. Their refresh token is stored encrypted (AES-256-GCM).
- **Schedule:** **Day / Week / Month / Year / Agenda** views of everyone's events plus interviews, colored by person. You can show or hide people. Free/transparent blocks sit behind real meetings. The Year view shades each day by how busy it is; click a day to open it.
- **Time zones:** the **🌐 button** sets the *primary* zone (the calendar is laid out in it; defaults to your device) and up to 4 extra zones with optional labels like "NY office".
  - Each extra zone gets its own hour column, with +1/−1 markers when it's a different day there.
  - A live clock shows the current time in every zone.
  - The interview form shows the slot converted into each zone.
  - Settings are saved per browser.
- **Interviews:** added manually in Business Center; they are not written to Google. While you fill in the form, it checks the interviewer's calendar and warns about overlaps. Statuses: scheduled, completed, cancelled, no-show.
- **Outlook / Microsoft 365:** the invite page offers **Continue with Google** and **Continue with Microsoft**. Outlook calendars are read-only, use `Calendars.Read`, and show on the same schedule. Microsoft rotates refresh tokens; each new one is encrypted and saved automatically.
- **Mailboxes (read-only):** Gmail and Outlook / Microsoft 365 through sign-in, or **any other mailbox over IMAP** (QQ, 163/126, Tencent and Aliyun business mail, Yahoo, iCloud, company servers…).
  - An invite asks for the **calendar**, the **mailbox**, or both. Google's and Microsoft's screens let the person untick each, and the result page says what was granted.
  - IMAP: add a mailbox under **Mail → Add mailbox** (presets fill in the server), or send a mail invite so the person types their own password. Use the **authorization code (授权码) / app password**, not the normal password. The login is checked before it's saved and stored encrypted.
  - IMAP opens the inbox read-only (`EXAMINE`, `BODY.PEEK`), so reading never marks mail as read. Chinese charsets (GBK, GB18030, Big5) are decoded.
  - Search: Gmail syntax for Gmail, KQL for Outlook, and `from:`, `to:`, `subject:`, `is:unread`, `OR` and plain words for IMAP.
  - HTML emails render in a sandbox: no scripts, and remote images stay blocked until you click **Show images**.
  - An interview's details list emails with the candidate from the interviewer's mailbox. Every opened message is logged with who read it.
- **Integrations (stored in the database):** Google and Microsoft OAuth apps (client ID, client secret, tenant) are set under **Call Manager → Integrations**, stored encrypted in `app_settings`, and take effect immediately — no restart. `GOOGLE_*` / `MICROSOFT_*` in `.env` are only used when nothing is saved there.
- **Permissions:** `calls.view` (schedule and interviews), `calls.manage` (add and edit interviews), `calls.connections` (invite people, add and disconnect calendars and mailboxes), `calls.mail` (read shared mailboxes), `calls.settings` (integrations).

**One-time Google setup** (step by step in the app under Call Manager → Integrations):
1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API** and the **Gmail API**.
2. **OAuth consent screen:**
   - Choose External, add the scopes `.../auth/calendar.readonly` and `.../auth/gmail.readonly`.
   - While the app is in *Testing*, add each person's Gmail as a **test user**.
   - Gmail is a **restricted** scope: it works for test users, but publishing it for anyone requires Google's security assessment.
3. **Credentials → OAuth client ID → Web application.** Add the **Authorized redirect URI** shown on the Integrations page (`APP_URL` + `/api/calls/oauth/callback`).
4. Paste the client ID and secret into **Integrations → Google** and save.

**One-time Microsoft setup (Outlook calendar and mail):**
1. In [Microsoft Entra admin center](https://entra.microsoft.com/), go to **App registrations → New registration**. Choose **any organizational directory and personal Microsoft accounts**.
2. Redirect URI: platform **Web**, the address shown on the Integrations page (`APP_URL` + `/api/calls/oauth/microsoft/callback`).
3. **API permissions → Microsoft Graph → Delegated:** `Calendars.Read`, `Mail.Read`, `User.Read`, `offline_access`.
4. **Certificates & secrets → New client secret.** Paste the Application (client) ID and the secret's *value* into **Integrations → Microsoft** and save.

**Back up `backend/data/secret.key`.** Without it, stored calendar tokens, IMAP logins and the integration settings can't be decrypted, and everything has to be set up and connected again.

## Job Applications

**What it does**
- **Profiles:** a candidate persona with full name, location, target role, a color and notes, plus the mailboxes that belong to it (connected under **Call Manager → Mail**; for reference).
- **Applications are recorded by the browser extension "天下 Job Tracker"** (`extension/`): when your apply tool calls `{API_BASE}/api/applications/{generationId}/outcome` in a tab and the call succeeds, the extension sends the job page URL (and page title) to Business Center with `applied: true`. Calls whose body says `"applied": false` are ignored; the same `generationId` is stored once. Failed sends are queued and retried every minute.
- **Source detection from the URL:** job boards (LinkedIn, Indeed, Glassdoor, BOSS直聘, 智联招聘, 前程无忧, 猎聘, 拉勾…), applicant-tracking systems (Greenhouse, Lever, Workday, Ashby, SmartRecruiters, iCIMS, Jobvite, BambooHR, Workable, Taleo, SuccessFactors…) — many ATS also give the company (`boards.greenhouse.io/acme`). Anything else is **Other**, grouped by domain ending (`.com`, `.ai`, `.io`, `.xyz` …), with the company taken from the domain.
- **Stages, set by hand:** applied → interview → tech → final → offer, or rejected (inline on the Applications page). Applications can also be added by hand.
- **Apply monitoring dashboard:** applications per day per profile (line chart), each profile's share (donut), the stage funnel, applications by source, and totals for 7 / 30 / 90 days.
- **Permissions:** `jobs.view` (dashboard, applications, profiles), `jobs.manage` (edit profiles, extension keys, add and update applications).

**Installing the extension**
1. In **Job Applications → Profiles**, create an **extension key** for the profile (shown once; a new key replaces the old one).
2. Download the extension from the Profiles page (`/downloads/tianxia-job-tracker.zip`, built from `extension/` by `npm run build`) and unzip it — or use the `extension/` folder from the repo.
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the folder.
4. In the extension's **Settings**, enter the Business Center address and the key (optionally your apply tool's API address to limit what it watches) and save; Chrome asks for permission once.

**When the apply tool is itself an extension:** Chrome never lets one extension see another extension's network requests (nor debug it), so the tool hands each application over with one message after its outcome call. The Job Tracker has a fixed ID (pinned by `key` in its manifest), shown with a copy-ready snippet in its Settings:

```js
chrome.runtime.sendMessage('gnicjdcoclljmbcdiogjoomdlklpclfj', {
  type: 'tianxia.applied', generationId, url: jobTab.url, title: jobTab.title, applied: true,
}, () => void chrome.runtime.lastError)
```

`url`/`title` are optional (the active tab is used); `applied: false` is ignored; a repeated `generationId` is stored once. Settings can restrict hand-offs to the tool's extension ID.

The extension authenticates with `Authorization: Bearer txk_…` against `POST /api/jobs/capture` (`{url, applied, title?, generation_id?}`) and `GET /api/jobs/capture/me`.

## Desktop app (`desktop/`)

An Electron app that opens your Business Center server in its own window — the same backend and frontend as the browser, so every deploy reaches it too.

```bash
cd desktop
npm install
npm start            # run it
npm run dist:win     # installer → desktop/dist/Tianxia-Business-Center-<version>-win-x64.exe
```

- On first start it asks for the server address (default `https://business-center-mu.vercel.app`); change it later under **File → Change server…**. Settings live in `%APPDATA%/天下 Business Center/settings.json`.
- One window (a second start focuses it); its size and place are remembered; you stay signed in.
- Links to other sites open in your browser. Google and Microsoft sign-in pages always open in the browser — they refuse embedded windows — so connect calendars and mailboxes with the invite link (Calls → Calendars) or from the browser.
- If the server can't be reached it shows a page with **Retry** and **Change server**.
- The installer isn't code-signed, so Windows SmartScreen asks once ("More info → Run anyway"). Sign it with a certificate to remove that (`CSC_LINK` / `CSC_KEY_PASSWORD` for electron-builder).
- When running from a VS Code terminal, `ELECTRON_RUN_AS_NODE` may be set — `unset` it first, or Electron starts as plain Node.

## How license keys work

An Ed25519 signature is 64 bytes, too long to type, so the 16-character key is a **fingerprint of the signature**:

1. The license's claims (id, product, payload, customer, features, issue/expiry time, key id) are signed with Ed25519.
2. The key is `SHA-256(signature)[:10]` encoded in Crockford base32 (no `I L O U`).
3. Verification finds the license by key, checks the payload, verifies the signature with the public key, and confirms the key matches it. Then it checks product, revocation and expiry.

Each license also has an **activation token** (`claims.signature`) that apps can verify offline with the public key. **Back up `backend/data/ed25519.seed`.**

## API

Public:

| Method | Path | |
|---|---|---|
| POST | `/api/auth/login` | `{username, password}` → `{token, user}`, or `{two_factor_required, ticket}` when 2FA is on |
| POST | `/api/auth/login/2fa` | `{ticket, code}` → `{token, user}` (authenticator or recovery code) |
| POST | `/api/auth/register` | `{username, name?, password}` (when enabled) |
| GET | `/api/auth/config` | `{registration}` |
| POST | `/api/verify` | `{payload, license_key, product?}` |
| POST | `/api/verify/token` | `{token}` |
| GET | `/api/public-key` | Ed25519 public key |

Signed in (`Authorization: Bearer <jwt>`). Each route needs one of the listed permissions; admins have all of them:

| Route | Permission |
|---|---|
| `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/unlock`, `GET/DELETE /api/auth/sessions[/{id}]`, `POST /api/auth/sessions/revoke-others`, `PATCH /api/auth/profile`, `POST /api/auth/password`, `GET /api/permissions`, `GET /api/auth/2fa`, `POST /api/auth/2fa/{setup,enable,disable,recovery-codes}` | any signed-in user |
| `GET /api/licensing/stats` | `dashboard.view` or `licenses.view` |
| `GET /api/licenses`, `GET /api/licenses/{id}` | `licenses.view` |
| `POST /api/licenses`, `GET /api/payload/random` | `licenses.create` |
| `POST /api/licenses/{id}/revoke`, `/restore` | `licenses.revoke` |
| `GET /api/products` | `products.view` (also `licenses.*`, `verify.use`) |
| `POST /api/products`, `DELETE /api/products/{id}` | `products.manage` |
| `GET/POST /api/users`, `PATCH/DELETE /api/users/{id}`, `POST /api/users/{id}/password`, `DELETE /api/users/{id}/2fa`, `DELETE /api/users/{id}/sessions`, `GET /api/sessions`, `DELETE /api/sessions/{id}` | `users.manage` |
| `GET /api/roles` | `roles.manage` or `users.manage` |
| `GET /api/calls/schedule?from&to&connections`, `GET /api/calls/interviews`, `GET /api/calls/conflicts`, `GET /api/calls/stats` | `calls.view` |
| `POST /api/calls/interviews`, `PATCH/DELETE /api/calls/interviews/{id}` | `calls.manage` |
| `GET/POST /api/calls/invites`, `POST /api/calls/connections/self`, `POST /api/calls/connections/imap`, `PATCH/DELETE /api/calls/connections/{id}` | `calls.connections` |
| `GET /api/jobs/stats?days`, `GET /api/jobs/profiles`, `GET /api/jobs/applications` | `jobs.view` |
| `POST/PATCH/DELETE /api/jobs/profiles[/{id}]`, `POST/DELETE /api/jobs/profiles/{id}/extension-key`, `GET /api/jobs/mailboxes`, `POST/PATCH/DELETE /api/jobs/applications[/{id}]` | `jobs.manage` |
| `POST /api/jobs/capture`, `GET /api/jobs/capture/me` | extension key (`Bearer txk_…`) |
| `GET /api/calls/settings`, `PUT/DELETE /api/calls/settings/{google\|microsoft}` | `calls.settings` |
| `GET /api/calls/connections/{id}/mail?q=`, `GET /api/calls/connections/{id}/mail/{msg}` | `calls.mail` |

Call Manager public endpoints (used by the invite link): `GET /api/calls/connect/{token}`, `POST /api/calls/connect/{token}/imap`, `GET /api/calls/oauth/start?token=&provider=google|microsoft`, `GET /api/calls/oauth/callback` (Google), `GET /api/calls/oauth/microsoft/callback`.
| `POST /api/roles`, `PATCH/DELETE /api/roles/{id}` | `roles.manage` |

## Configuration (`backend/.env`)

| Variable | Default |
|---|---|
| `ADDR` | `:8080` |
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/license_key?sslmode=disable` |
| `JWT_SECRET` | random per start (sessions end on restart). **Set it.** |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `guang` / `weilechenggong` (only used when no user exists) |
| `ALLOW_REGISTRATION` | `true` |
| `SIGNING_KEY` / `SIGNING_KEY_FILE` | — / `data/ed25519.seed` |
| `APP_URL` | `http://localhost:8080` (use `http://localhost:5173` in dev) |
| `SECRET_KEY` / `SECRET_KEY_FILE` | — / `data/secret.key` (encrypts Google tokens) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | empty = Call Manager runs without calendars |
| `GOOGLE_REDIRECT_URL` | `APP_URL` + `/api/calls/oauth/callback` |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` | empty = Outlook calendars not offered |
| `MICROSOFT_TENANT` | `common` |
| `MICROSOFT_REDIRECT_URL` | `APP_URL` + `/api/calls/oauth/microsoft/callback` |

## Checks

```powershell
cd backend;  go vet ./... ; go test ./...
cd frontend; npm run lint ; npm run build     # build includes the type-check
```

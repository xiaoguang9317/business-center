# Architecture

Business Center is a **modular monolith**: one Go server and one React app, split into self-contained **modules** (business areas) on top of a shared **platform** (infrastructure). One deployable, clear boundaries — modules can later be extracted if one ever needs to scale on its own.

```
license_key/
├── backend/                       Go API + embedded UI
│   ├── cmd/server/main.go         entry point → app.Run
│   ├── migrations/                all SQL migrations, numbered, embedded
│   ├── web/                       embeds the built frontend (web/dist)
│   └── internal/
│       ├── app/                   composition root — the ONLY place that lists modules
│       ├── platform/              shared infrastructure; never imports a module
│       │   ├── module.go          the Module interface
│       │   ├── authz/             permission catalog + Principal (signed-in user)
│       │   ├── config/            env / .env
│       │   ├── database/          pool, migrations, error mapping, tx helpers
│       │   ├── httpx/             JSON, errors, middleware, rate limit, Router
│       │   ├── security/          JWT, password hashing, Sealer (AES-GCM for stored secrets)
│       │   └── settings/          encrypted settings groups in the database (edited from the UI)
│       └── modules/
│           ├── calls/             Call Manager: Google/Outlook calendars, Gmail/Outlook/IMAP mail, schedule, interviews
│           ├── identity/          sign-in, registration, account, users, roles, route guard
│           ├── jobs/              Job Applications: profiles, applications from the browser extension, monitoring
│           ├── licensing/         products, licenses, verification, signing key
│           │   └── keys/          Ed25519 + key format (pure, unit-tested)
│           └── tickets/           Ticket Management: each user's daily / weekly / monthly / yearly tickets
├── extension/                     Chrome extension "天下 Job Tracker" (MV3; zipped into the frontend's public/downloads at build)
└── frontend/src/
    ├── main.tsx
    ├── app/                       composition root
    │   ├── modules.ts             the ONLY place that lists modules
    │   ├── router.tsx             routes assembled from modules
    │   ├── App.tsx                providers
    │   └── config.ts              app name, tagline, brand icon
    ├── core/                      framework layer; never imports a module
    │   ├── module.ts              the AppModule contract
    │   ├── api/client.ts          fetch wrapper, ApiError, token storage
    │   ├── auth/                  AuthProvider, useAuth/can(), RequireAuth, RequirePermission
    │   ├── layout/                AppShell, Sidebar, top bar, CommandPalette, UserMenu, Breadcrumbs
    │   ├── theme/  toast/  hooks/  lib/
    ├── ui/                        design system (Button, Modal, Drawer, inputs, Kpi, cards…)
    ├── modules/
    │   ├── home/                  business overview (built from module widgets)
    │   ├── calls/                 module.tsx · permissions.ts · types.ts · api/ · pages/ · components/ · lib/ · calls.css
    │   ├── identity/              module.tsx · permissions.ts · types.ts · api/ · pages/ · components/
    │   ├── licensing/             module.tsx · permissions.ts · types.ts · api/ · pages/ · components/ · lib/
    │   └── tickets/               module.tsx · permissions.ts · types.ts · api/ · pages/ · components/ · lib/ · tickets.css
    └── styles/                    theme.css (tokens) · components.css · shell.css
```

## Rules

1. **Dependencies point inward.** `modules → platform/core → nothing`. Platform/core never import a module. Modules don't import each other — share through platform/core, the API, or an interface the consuming module declares and `internal/app` wires up (e.g. `jobs.MailSource` is satisfied by the Call Manager via `internal/app/jobsmail.go`).
2. **A module owns its data.** Its tables, queries (`store.go`), handlers and permissions live in its folder. Other modules don't query its tables.
3. **Permissions are code, roles are data.** Each module declares its permission keys; admins combine them into roles. The built-in `admin` role always has everything, including permissions added later.
4. **The server is the security boundary.** Every private route declares its permissions in `Routes()`. The UI hides what you can't use, but never relies on that.
5. **One registration point per side.** `internal/app/app.go` and `src/app/modules.ts`.
6. **Admin-editable settings live in the database, not `.env`.** Use `platform/settings` (sealed JSON per key, e.g. `calls.google`) behind a permission, and let `.env` only provide a fallback. `.env` is for deployment facts (database URL, `APP_URL`, secret key files).
7. **Every UI string ships in English and Chinese** (`defineMessages(en, zh)` in the module's `i18n.ts`).

## Request flow

```
HTTP → Gin engine: Recover → LogRequests → SecureHeaders (Gin middleware)
     → public route                        → handler
     → private route → identity.Guard      → handler (authz.FromContext(ctx) = signed-in user)
                         ├ verifies JWT (signature, expiry, token version)
                         ├ reloads user + roles from DB (changes apply instantly)
                         └ checks the route's permissions → 401 / 403
```

## Adding a module — example: `crm` (customers)

### Backend

1. **Migration** — `backend/migrations/003_crm_customers.sql` (next number; never edit shipped migrations).
2. **Module package** — `backend/internal/modules/crm/`:

   ```go
   package crm

   const PermCustomersView = "customers.view"
   const PermCustomersManage = "customers.manage"

   var Permissions = []authz.Permission{
       {Key: PermCustomersView, Group: "CRM", Label: "View customers", Description: "…"},
       {Key: PermCustomersManage, Group: "CRM", Label: "Manage customers", Description: "…"},
   }

   type Module struct{ store *Store }

   func New(db *database.DB) *Module { return &Module{store: NewStore(db)} }
   func (m *Module) Name() string    { return "crm" }

   func (m *Module) Routes(r *httpx.Router) {
       r.Private("GET /api/crm/customers", m.list, PermCustomersView)
       r.Private("POST /api/crm/customers", m.create, PermCustomersManage)
   }
   ```

   The server runs on **Gin**; `httpx.Router` registers each route on the Gin engine, and handlers stay plain `http.HandlerFunc`s. Write patterns as `"METHOD /path/{param}"` and read parameters with `r.PathValue("param")` — the router converts them for Gin. One Gin rule: at a given position, every route must use the same parameter name (`/api/crm/customers/{id}` everywhere, never `{id}` here and `{customer}` there); fixed paths like `/api/crm/customers/export` next to `{id}` are fine.

   Use `httpx.JSON / Error / Decode / StoreError`, `database.MapErr / ExecOne / InTx`, and `authz.FromContext(r.Context())` for the current user.
3. **Register** in `internal/app/app.go`: add `crm.Permissions` to `authz.NewCatalog(...)` and `crm.New(db)` to the `modules` slice.

### Frontend

1. `src/modules/crm/permissions.ts` — `export const P = { CustomersView: 'customers.view', … } as const`
2. `types.ts`, `api/*.ts` (TanStack Query `queryOptions` + mutations), `pages/*.tsx` built from `@/ui` components and `PageHeader`.
3. `src/modules/crm/module.tsx`:

   ```tsx
   export const crmModule: AppModule = {
     id: 'crm', name: 'CRM', description: 'Customers and deals.',
     icon: Building2, color: ['#4BA3FF', '#2563EB'], path: '/crm',
     perms: [P.CustomersView],
     nav: [{ to: '/crm', label: 'Customers', icon: Building2, end: true, perms: [P.CustomersView] }],
     routes: [{ path: 'crm', handle: crumb('CRM'), children: [
       { index: true, element: <RequirePermission perms={[P.CustomersView]}><CustomersPage /></RequirePermission> },
     ]}],
     widgets: [{ id: 'crm-kpis', kind: 'stat', component: CustomerKpis, perms: [P.CustomersView] }],
     commands: [{ id: 'customer-new', label: 'Add a customer', icon: UserPlus, to: '/crm?new=1', perms: [P.CustomersManage], quick: true }],
   }
   ```
4. **Register** in `src/app/modules.ts`.

That's it. The sidebar section, routes, breadcrumbs, home KPIs and panels, launcher tile, command palette entries and the permission checkboxes in **Roles** all appear automatically. Users without the permission never see any of it.

## Integrations and secrets

Modules that talk to external services, like `calls` with Google, follow these rules:
- Keep the client in its own file (`google.go`). Make its endpoints configurable, so tests can run against a fake server (see `google_test.go`).
- Encrypt stored credentials with `security.Sealer` before they hit the database, and never return them from the API.
- Do OAuth round trips with a single-use, short-lived `state` stored server-side.
- Public pages a module needs, like the calendar connect link, go in its `publicRoutes`.

## Conventions

- **API paths:** `/api/<module>/…` for new modules. Existing paths stay: licensing's `/api/licenses`, `/api/products`, `/api/verify`, and identity's `/api/auth`, `/api/users`, `/api/roles`.
- **Permission keys:** `<resource>.<action>`, e.g. `customers.manage`.
- **Query keys:** start with the module id, e.g. `['crm', 'customers', filters]`, so a module can invalidate only its own cache.
- **URL state:** filters, the open record (`?id=`) and create dialogs (`?new=1`, via `useSearchFlag`) live in the URL, so links and the command palette can open them.
- **Styling:** Tailwind utilities with design tokens (`bg-surface`, `text-muted`, `border-border`, `text-accent`…), plus the component classes in `styles/`. Every token switches with `<html data-theme="dark">`.

# Platform Admin Console

## Status and boundaries

The current `frontend/admin` interface is a frontend-only product prototype backed by centralized,
fictional TypeScript records. Its `admin` / `1234` sign-in and profile-menu Log out action use a
per-tab `sessionStorage` flag to gate preview navigation only. This can be bypassed in the browser
and is not authentication or authorization. The app has no server session, API, payment, billing,
job, identity, telemetry, backup, or database connection. Do not use it for live platform operations.

The Super Admin surface contains platform tenant and subscription metadata only. It does not expose
tenant leads, customer invoices, payments, files, or other private business records. All shown
metrics are illustrative; monitoring-dependent values say “Monitoring not connected.” Plan
entitlement checkboxes save their illustrative selections in this browser only; they do not change
plan records or customer access. Other actions that could change system state open a local preview
and send no request.

The brief referenced three product/design/database PDFs. They are not present in this repository;
this implementation follows the pasted task brief, `ARCHITECTURE.md`, and the available UI design
tokens. Routes and models below are provisional presentation contracts, not approved API DTOs or
database structures.

## Route map

All routes are composed by the App Router catch-all at
`frontend/admin/src/app/super-admin/[[...slug]]/page.tsx`; `/` redirects to `/super-admin`.

| Route                                          | Console area              | Current interface                                                                                        |
| ---------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `/super-admin`                                 | Dashboard                 | Company lifecycle, subscription metrics, actions, renewals, service connection state                     |
| `/super-admin/analytics`                       | Platform Analytics        | Aggregate acquisition, subscription, and usage preview                                                   |
| `/super-admin/companies`                       | Companies                 | Searchable, sortable, filterable, paginated directory; create tenant preview persists in browser storage |
| `/super-admin/companies/[tenant-id]`           | Company detail            | Platform metadata tabs, including company-specific Entitlements grants                                     |
| `/super-admin/provisioning`                    | Onboarding & Provisioning | Job table and preview actions                                                                            |
| `/super-admin/identities`                      | Identity Directory        | Company POC contacts: name, email, mobile, company, workspace, status, role, last active                |
| `/super-admin/modules`                         | Modules & Features        | Live workspace module catalog plus per-tenant entitlement editor                                         |
| `/super-admin/plans`                           | Plans & Entitlements      | Plan directory and entitlement comparison                                                                |
| `/super-admin/plans/[plan-id]`                 | Plan detail               | Plan metadata, entitlement comparison, and preview tabs                                                  |
| `/super-admin/subscriptions`                   | Subscriptions             | Platform subscription directory                                                                          |
| `/super-admin/subscriptions/[subscription-id]` | Subscription detail       | Billing terms, lifecycle, provider, live invoice, payment, and usage tabs                                 |
| `/super-admin/billing`                         | Billing & Invoices        | Live CRMS SaaS invoice directory. Generated invoices show Paid. Tenant search/select shows one tenant's IST-dated details. View, download, and send remain available |
| `/super-admin/billing/[invoice-id]`            | Invoice detail            | Live invoice metadata, generated document, download, and send                                            |
| `/super-admin/payments`                        | Payments & Refunds        | Live stored settlement records, one per platform invoice. Generated invoices show Paid. Tenant search/select shows one tenant's IST-dated details; no payment/refund execution |
| `/super-admin/payments/[transaction-id]`       | Transaction detail        | Live settlement metadata for one platform invoice                                                        |
| `/super-admin/usage`                           | Usage & Limits            | Saved storage, email, and API usage. Storage is collected every 45 minutes IST. Dropdown select shows one tenant; unselected shows every company in the paginated table |
| `/super-admin/health`                          | System Health             | Live API, database, Auth, storage, email, billing, and usage-job checks. Healthy is green, warning is orange, severe is red, and each unhealthy row includes the issue. The retired `/super-admin/incidents` path redirects here. |
| `/super-admin/backups`                         | Backup & Recovery         | Live recovery scopes, logical backups, verification, restore drills, download, and retention policy. Production restore requests are recorded and blocked. |
| `/super-admin/tickets`                         | Support Tickets           | Live company support queue. Create a ticket, filter by status, assignee, category, and company, and open a ticket for assignment, notes, and status changes. |
| `/super-admin/tickets/[ticket-id]`             | Ticket detail             | Live request, priority, assignee, notes, and status actions. Closed tickets can reopen.                   |
| `/super-admin/announcements`                   | Announcements             | Live platform notices. Compose a draft, schedule, or publish for all companies, one company, or one plan. Email delivery is not connected. |
| `/super-admin/announcements/[announcement-id]` | Announcement detail       | Live message, audience, IST schedule, and publish, archive, or restore actions.                            |
| `/super-admin/administrators`                  | Administrators & Roles    | Live platform operator directory, role catalog, invite, and access changes                                |
| `/super-admin/administrators/[administrator-id]` | Administrator detail    | Live operator record, role, MFA, last login, suspend, reactivate, or revoke                               |
| `/super-admin/audit`                           | Audit Logs                | Live read-only platform audit history. Search, action filter, saved views, columns, export, and pagination run against recorded events. |
| `/super-admin/settings`                        | Platform Settings         | Sectioned settings: Platform profile, Branding, Invoices, Billing policy, Usage thresholds; no settings table |

Global search is restricted in code to the mock platform resource types: companies, subscriptions,
SaaS invoices, jobs, and support tickets. It has no tenant business search path.

The route-specific filter fields, operators, URL/saved-view behavior, detail-tab scope, and
future API data requirements are documented in
[SUPER_ADMIN_FILTER_CAPABILITY_MATRIX.md](SUPER_ADMIN_FILTER_CAPABILITY_MATRIX.md).

## Component and data map

- `frontend/admin/src/features/platform/platform-console.tsx` owns the interactive app shell, grouped
  navigation, local sidebar/theme preferences, command search, dashboard, analytics, resource
  directory, tabbed details, action preview, and record drawer.
- `frontend/admin/src/features/platform/data.ts` owns the typed mock DTO shape, consistent sample
  tenants/plans/subscriptions/invoices/jobs/tickets/grants, section metadata, and navigation map.
- `frontend/admin/src/app/globals.css` owns the admin palette, dense layout, table states, responsive
  breakpoints, light/dark variants, and reduced-motion behavior.
- `frontend/admin/src/app/super-admin/[[...slug]]/page.tsx` resolves the route slug into the console;
  `frontend/admin/src/app/page.tsx` redirects the app root to the dashboard.

The current record adapter is local static data, not an API service. When backend endpoints are
approved, replace reads in `data.ts` with typed API adapters while preserving these UI route
boundaries. Keep API authorization authoritative; the UI has no permission enforcement.

## Interaction behavior

- Navigation groups, route links, collapse/expand, theme toggle, command palette (`Ctrl/Cmd+K`),
  allowlisted search, quick and advanced filters, sorting, pagination, column visibility, saved
  views, URL history, and empty-search recovery are local interactions.
- CSV export offers the current page or all matching rows and uses only visible columns.
- The first identity column and row double-click open the right-side metadata drawer. The Action
  ⋮ control opens a compact overflow menu (View details, Copy ID, Retry when available, Open
  company/full record). Supported demo record types still link to detail routes from the drawer.
- Plan entitlement checkboxes toggle capabilities per plan and persist in browser local storage for
  this prototype only; they do not update a live plan or call a service.
- Company Management can add a tenant preview using company, owner, email, and plan details. The
  preview row persists in this browser only; it does not provision a workspace or send an invitation.
- Platform Settings is a left-nav workspace with one card per section. Each section uses labeled
  inputs, selects, and number fields (no toggles), Save changes and Discard changes with an unsaved
  indicator, a last-saved IST timestamp, an explicit note of what is applied versus only saved, and
  a conflict message with Reload when another operator saved first. Sections save through
  `PATCH /api/platform/setting-sections/:key`; the invoice template still saves through
  `PATCH /api/platform/invoice-template`. The sign-in screen reads `GET /api/platform/public-branding`.
- Billing & Invoices reads live platform subscription invoices. Row actions can view, download, and
  send the generated invoice. Send uses the email entered in the invoice viewer.
- Other state-changing controls open a preview dialog. They do not persist a change or call a service.
- System Health reads live probe results. Missing optional providers and unapplied usage migrations
  are warning states with the issue text, not successful health checks.
- Support Tickets reads the live queue from `GET /api/platform/tickets`. New ticket records a
  company request. Ticket detail can change priority or assignee, add a note, mark waiting, resolve,
  close, or reopen. Ticket history is stored on the server and is not shown on the detail page.
- Announcements reads the live notice list from `GET /api/platform/announcements`. Compose can save
  a draft, schedule in IST, or publish for all companies, one company, or one plan. Detail can edit
  draft or scheduled notices, publish, archive, or restore a draft. Publishing stores the platform
  record. Email and tenant inbox delivery are not connected.
- Audit Logs reads the live event list from `GET /api/platform/audit`. Search matches event
  reference, actor, action, company, tenant ID, and target. The Action quick filter, saved views,
  columns, CSV export, and pagination run against those live rows. Records cannot be edited or
  deleted. Dates display in IST. The list refreshes every 10 seconds while the page is open.
- Administrators & Roles reads the live operator directory from `GET /api/platform/administrators`.
  Super Admin can invite an operator with a one-time temporary password, then change name, role,
  suspend, reactivate, or revoke. Invited operators must change the temporary password before the
  account becomes active. MFA shows verified Auth factors. Email code sign-in is not MFA. Platform
  roles never open tenant business records.
- Backup & Recovery reads live recovery scopes and backup jobs. The summary cards show recovery
  readiness, last and next backup times in IST, retention, RPO/RTO, and failed jobs with the full  issue text. Create backup, verify, download, restore drill, and policy updates call the platform
  API. Production restore stays blocked.

## Backend and infrastructure integration required

1. Platform authentication, server-side operator permissions, session lifecycle, and MFA policy.
2. Versioned, authorized platform APIs for tenant metadata, lifecycle previews/updates, membership
   summaries, provisioning, plans/entitlements, subscriptions, billing and audit events.
3. Billing provider event and reconciliation contracts before displaying verified payment states;
   payment and refund initiation remain excluded until separately authorized and reviewed.
4. Usage metering and aggregate analytics definitions, including cohort, churn, and currency rules.
5. Observability contracts for API, PostgreSQL, Redis/workers, private storage, email, and billing.
6. Queue APIs and safe retry/idempotency contracts; backup and recovery provider APIs.
7. Support Access is removed from the Super Admin console. If a future grant workflow is added,
   keep scoped authorization, expiry, revocation, and audit evidence. No impersonation endpoint
   should be added.
8. Remaining settings APIs. Platform administrators and announcements persist in the
   platform database; announcement email and tenant inbox delivery remain unimplemented.
9. Product owner review of the unavailable blueprint, UI/UX specification, and database design
   before treating commercial values or capability packaging as approved.

No backend, database, schema, migration, auth, API contract, or workspace app files were changed for
this frontend task.

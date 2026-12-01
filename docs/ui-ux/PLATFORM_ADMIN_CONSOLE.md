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
| `/super-admin/companies/[tenant-id]`           | Company detail            | 11 tabs of platform metadata; tenant business records are excluded                                       |
| `/super-admin/provisioning`                    | Onboarding & Provisioning | Job table and preview actions                                                                            |
| `/super-admin/identities`                      | Identity Directory        | Login identity references and company membership summary                                                 |
| `/super-admin/modules`                         | Modules & Features        | CRMS capability registry                                                                                 |
| `/super-admin/plans`                           | Plans & Entitlements      | Plan directory and entitlement comparison                                                                |
| `/super-admin/plans/[plan-id]`                 | Plan detail               | Plan metadata, entitlement comparison, and preview tabs                                                  |
| `/super-admin/subscriptions`                   | Subscriptions             | Platform subscription directory                                                                          |
| `/super-admin/subscriptions/[subscription-id]` | Subscription detail       | Billing terms, lifecycle, provider, invoice, payment, and usage preview tabs                             |
| `/super-admin/billing`                         | Billing & Invoices        | CRMS SaaS invoice directory                                                                              |
| `/super-admin/billing/[invoice-id]`            | Invoice detail            | Invoice metadata and printable preview                                                                   |
| `/super-admin/payments`                        | Payments & Refunds        | Platform transaction metadata; no payment/refund execution                                               |
| `/super-admin/payments/[transaction-id]`       | Transaction detail        | Provider transaction metadata preview                                                                    |
| `/super-admin/usage`                           | Usage & Limits            | Storage, email, and API sample consumption                                                               |
| `/super-admin/health`                          | System Health             | Explicit unavailable telemetry state and service directory                                               |
| `/super-admin/incidents`                       | Incidents                 | Fictional service incident register                                                                      |
| `/super-admin/backups`                         | Backup & Recovery         | Provider status unavailable; no restore action                                                           |
| `/super-admin/tickets`                         | Support Tickets           | Support metadata directory                                                                               |
| `/super-admin/tickets/[ticket-id]`             | Ticket detail             | Request, assignment, grant, and history preview                                                          |
| `/super-admin/support-access`                  | Support Access            | Scoped, customer-approved, time-limited access grant metadata; no impersonation                          |
| `/super-admin/announcements`                   | Announcements             | Draft and publication history preview                                                                    |
| `/super-admin/administrators`                  | Administrators & Roles    | Internal platform admin list and proposed role labels                                                    |
| `/super-admin/audit`                           | Audit Logs                | Searchable, read-only audit metadata                                                                     |
| `/super-admin/settings`                        | Platform Settings         | Add custom preview rows; local browser storage only, no live configuration changes                       |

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
- Record rows open a metadata drawer and supported demo record types link to detail routes.
- Plan entitlement checkboxes toggle capabilities per plan and persist in browser local storage for
  this prototype only; they do not update a live plan or call a service.
- Company Management can add a tenant preview using company, owner, email, and plan details. The
  preview row persists in this browser only; it does not provision a workspace or send an invitation.
- Platform Settings allows adding preview rows. New rows persist in this browser only and do not
  update live platform configuration.
- Other state-changing controls open a preview dialog. They do not persist a change or call a service.
- “Monitoring not connected,” integration-dependent policy, and provider status are explicit states,
  not successful health checks.
- The invoice print view is a local visual preview, not an issued invoice.

## Backend and infrastructure integration required

1. Platform authentication, server-side operator permissions, session lifecycle, and MFA policy.
2. Versioned, authorized platform APIs for tenant metadata, lifecycle previews/updates, membership
   summaries, provisioning, plans/entitlements, subscriptions, billing and audit events.
3. Billing provider event and reconciliation contracts before displaying verified payment states;
   payment and refund initiation remain excluded until separately authorized and reviewed.
4. Usage metering and aggregate analytics definitions, including cohort, churn, and currency rules.
5. Observability contracts for API, PostgreSQL, Redis/workers, private storage, email, and billing.
6. Queue APIs and safe retry/idempotency contracts; incident, backup, and recovery provider APIs.
7. Customer-approved support access grant workflow, scoped authorization, expiry, revocation, and
   audit evidence. No impersonation endpoint should be added.
8. Platform announcements, administrative roles, and approved settings APIs.
9. Product owner review of the unavailable blueprint, UI/UX specification, and database design
   before treating commercial values or capability packaging as approved.

No backend, database, schema, migration, auth, API contract, or workspace app files were changed for
this frontend task.

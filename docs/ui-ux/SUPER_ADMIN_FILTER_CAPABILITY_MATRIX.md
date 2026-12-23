# Super Admin Filtering Capability Matrix

## Scope and data status

This matrix describes the local interface implemented in `frontend/admin`. Dashboard and
Companies filters operate on live tenant records from the platform API. Other resource
directories still filter the fictional TypeScript records in
`frontend/admin/src/features/platform/data.ts`. Those remaining controls are a reviewable UI
prototype, not operational filters over live customer data.

The admin prototype has 19 top-level routes: dashboard, analytics, and 17 resource directories.
The filter definitions are explicit per resource in `filtering.ts`. Search only checks the
listed search fields, and filter fields/operators are validated against that route's allowlist.
No SQL is generated in the browser.

## Route matrix

| Route                         | Quick controls                                                              | Advanced fields                                                                                                                                                                         | Data capability and limitations                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/super-admin`                | Registration period; plan; lifecycle; billing interval; subscription cohort | Dashboard controls, custom date range                                                                                                                                                   | Derived from fictional company/subscription rows. INR is the only currency shown. Health and action-center items are not filtered; no telemetry is connected.              |
| `/super-admin/analytics`      | Registration period; plan; lifecycle; billing interval; subscription cohort | Analytics controls, custom date range                                                                                                                                                   | Aggregates sample companies, subscriptions and usage. Churn, conversion history, and time-series chart points are unavailable or illustrative.                             |
| `/super-admin/companies`      | Lifecycle; plan                                                             | Company; tenant ID; subscription ID; workspace slug; owner; administrator email; plan; lifecycle; registration/renewal dates                                                            | Live tenant metadata from `GET /api/v1/platform/tenants`. Tenant ID is the operator code such as `0000271`, including the registration-order sequence used before migration `0009` is applied. Each company is linked to one subscription ID such as `SUB-000001`. Search matches company, tenant ID, subscription ID, slug, owner, email, and plan. No tenant business records. |
| `/super-admin/provisioning`   | Status; job type; company                                                   | Job ID (`JOB-000001`); job type; company; status; attempts; queued date; duration; sanitized error                                                                                      | Live setup jobs from `GET /api/v1/platform/provisioning`. Client-side filters run on the loaded jobs. Job IDs are sequential `JOB-` codes. Retry needs migration 0010 for UUID jobs. |
| `/super-admin/identities`     | Status; company; company role                                               | Name; email; mobile; company; workspace; status; company role; last active; Auth user ID                                                                                                | Live company POC / tenant administrator identities from `GET /api/v1/platform/identities`. Columns show name, email, mobile, and company for Super Admin contact lookup. Mobile comes from Auth phone / metadata. Client-side filters run on the loaded rows. Search text is excluded from URLs and saved views. |
| `/super-admin/modules`        | Category; availability                                                      | Module; key; category; workspace pages; page count; availability; grant rule; eligible plans                                                                                            | Live catalog from the workspace module registry (`tenantWorkspaceModules`). Tenant module access loads/saves per-company grants via entitlements API. Persistence needs migration 0006. |
| `/super-admin/plans`          | Status                                                                      | Plan; catalog price (INR); companies on plan; status                                                                                                                                    | Live catalog from `GET /api/v1/platform/plans` (`platform.plans`). Create/edit/delete via Super Admin API. Tenant-wise plan panel uses live tenants. Storage/email limits need migration 0007. |
| `/super-admin/subscriptions`  | Lifecycle; plan; billing interval                                           | Subscription ID; tenant ID; company; plan; interval; amount (INR); lifecycle; billing period; renewal date | Live one-subscription-per-company rows from `GET /api/v1/platform/subscriptions`. Subscription ID is `SUB-000001` and Tenant ID is the same operator code shown on Companies, such as `0000271`. Search matches either identifier, company, plan, interval, and lifecycle. Each subscription has one live platform invoice. Payment-provider events are not stored. |
| `/super-admin/billing`        | Invoice state; plan                                                         | Invoice number; company; tenant ID; subscription; plan; total/paid amount (INR); issued date and time; due date and time; invoice state                                          | Live platform invoices from `GET /api/v1/platform/invoices`. Generated invoices are Paid. A tenant search/select panel filters the table and shows only that tenant. Search matches invoice number, company, tenant ID, subscription ID, plan, and administrator email. Search text is excluded from URLs and saved views. Invoice persistence needs migration 0014. |
| `/super-admin/payments`       | Payment state; currency                                                     | Transaction; company; tenant ID; subscription; invoice; provider; amount (INR); currency; state; payment date and time; provider reference                                                                                | Live settlement records from platform invoices. Generated invoices are Paid. A tenant search/select panel filters the table and shows only that tenant. Search matches transaction, company, tenant ID, subscription, invoice, and provider reference. No payment/refund operation. Search text is excluded from URLs and saved views.                                            |
| `/super-admin/usage`          | Plan; reported threshold                                                    | Company; tenant ID; subscription ID; plan; storage; email/API usage; billing period; measured date and time; threshold                                                                 | Saved metered usage for each company in the current IST month. Storage is collected on the interval saved in Platform Settings (default every 45 minutes IST); Near limit alerts use the saved warning percentages. A tenant dropdown shows only that tenant's meters and tracking events, and filters the table to that company. With no tenant selected, the table lists every company with pagination. Search matches company, tenant ID, subscription, plan, and period. Search text is excluded from URLs and saved views. Persistence uses migrations 0007, 0016, and 0017, which are applied on the hosted project. |
| `/super-admin/health`         | Health status; severity                                                     | Service; endpoint; status; severity; latency; last check IST; issue                                                                                                      | Live platform status from `GET /api/v1/platform/status`. Search matches service, endpoint, status, severity, and issue. Search text is excluded from URLs and saved views. |
| `/super-admin/backups`        | Type; status; recovery readiness                                            | Backup; type; created date IST; scope; status; severity; retention; recovery readiness; size; checksum; evidence; issue                                                                     | Live backup API. Search matches backup, type, scope, status, severity, recovery, evidence, issue, and checksum. Search text is excluded from URLs and saved views. |
| `/super-admin/tickets`        | Status; assignee; category; company                                         | Ticket; subject; company; category; priority; opened by; assignee; status; opened/closed dates                                                                                         | Live support queue from `GET /api/v1/platform/tickets`. Search matches ticket ID, subject, company, requester, assignee, and category. Search text is excluded from URLs and saved views. Migration 0022 is applied on the hosted project. |
| `/super-admin/announcements`  | State; type                                                                 | Announcement; type; audience; status; scheduled/updated dates; author                                                                                                                   | Live platform notices from `GET /api/v1/platform/announcements`. Search matches announcement ID, title, type, audience, and status. Search text is excluded from URLs and saved views. Email delivery is not connected. Migration 0023 is applied on the hosted project. |
| `/super-admin/administrators` | Status; role; MFA                                                           | Administrator; email; role; status; MFA; last login                                                                                                                                     | Live operator directory from `GET /api/v1/platform/administrators`. MFA is verified Auth factor enrollment. Email code sign-in is not MFA. Search text is excluded from URLs and saved views. |
| `/super-admin/audit`          | Action                                                                      | Event reference; actor; action; company; target; event date; sanitized detail                                                                                                           | Live read-only audit history from `GET /api/v1/platform/audit`. Search matches event reference, actor, action, company, tenant ID, and target. Search text is excluded from URLs and saved views. Migration 0025 adds operator event codes. |
| `/super-admin/settings`       | None                                                                        | None                                                                                                                                                                                    | No table or filters. The page is a sectioned settings workspace saved through the setting-sections API; the invoice template is saved through the invoice-template API. |

### Field-level contract

The field keys and types below are the complete inventory declared in `filterSchemas`. A `†`
marks a related-entity display value and `[multi]` marks a multi-value field. Unless marked
related, fields are direct values from local fictional rows in `frontend/admin/src/features/platform/data.ts`.

| Page           | Filter field inventory (`key:type`)                                                                                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard      | `registrationRange:select`, `dateFrom:date`, `dateTo:date`, `planFilter:select`, `lifecycleFilter:select`, `intervalFilter:select`, `cohortFilter:select`                                                                                                  |
| Analytics      | `period:select`, `dateFrom:date`, `dateTo:date`, `planFilter:select`, `lifecycleFilter:select`, `intervalFilter:select`, `cohortFilter:select`                                                                                                             |
| Companies      | `company:text`, `tenant:identifier`, `subscription:identifier`, `slug:text`, `owner:text`, `plan:select`, `status:select`, `registered:date`, `renewal:date`                                                                                              |
| Provisioning   | `id:identifier`, `type:select`, `tenant:select†`, `state:select`, `attemptsCount:number`, `queuedDate:date`, `duration:text`, `error:text`                                                                                                                  |
| Identities     | `name:text`, `email:text`, `identity:identifier`, `status:select`, `companies:text`, `membership:select`, `lastSeen:date`                                                                                                                                  |
| Modules        | `module:text`, `key:text`, `category:select`, `description:text`, `availability:select`, `dependencies:text`, `plans:select[multi]`                                                                                                                        |
| Plans          | `plan:text`, `version:text`, `price:number (INR)`, `billing:select`, `storage:number`, `email:number`, `status:select`                                                                                                                                     |
| Templates      | `template:text`, `category:select`, `modules:select[multi]`, `pipeline:text`, `workflow:text`, `fields:text`, `approval:text`, `version:text`, `status:select`                                                                                             |
| Rollouts       | `feature:text`, `featureId:identifier`, `stage:select`, `audience:select`, `plans:select[multi]`, `selected:text†`, `percent:number (%)`, `state:select`, `updated:date`                                                                                   |
| Subscriptions  | `id:identifier`, `tenant:identifier`, `company:select†[multi]`, `plan:select`, `interval:select`, `amount:number (INR)`, `status:select`, `period:text`, `renewal:date` |
| Billing        | `number:identifier`, `company:select†[multi]`, `subscription:identifier†[multi]`, `currency:select`, `total:number (INR)`, `paid:number (INR)`, `due:date`, `status:select`, `provider:identifier`                                                         |
| Payments       | `transaction:identifier`, `company:select†[multi]`, `invoice:identifier†[multi]`, `provider:select`, `amount:number (INR)`, `currency:select`, `status:select`, `date:date`, `providerRef:identifier`                                                      |
| Usage          | `company:text†`, `plan:select`, `storage:number`, `email:number`, `api:number`, `period:select`, `alert:select`                                                                                                                                            |
| Health         | `service:select`, `endpoint:text`, `status:select`, `severity:select`, `issue:text`                                                                                                                                                                        |
| Jobs           | `id:identifier`, `type:select`, `tenant:select†[multi]`, `state:select`, `attempts:number`, `queued:date`, `duration:text`, `error:text`                                                                                                                   |
| Backups        | `backup:text`, `kind:select`, `created:date`, `scope:select`, `status:select`, `severity:select`, `retention:text`, `recovery:select`, `size:text`, `checksum:text`, `source:text`, `issue:text`                                                           |
| Tickets        | `id:identifier`, `subject:text`, `company:select†[multi]`, `openedBy:text`, `assignee:select`, `status:select`, `created:date`, `closed:date`, `category:select`                                                                                           |
| Support access | `id:identifier`, `ticket:identifier†[multi]`, `company:select†[multi]`, `operator:select`, `approver:text`, `scope:text`, `expires:date`, `status:select`                                                                                                  |
| Announcements  | `title:text`, `type:select`, `audience:select`, `status:select`, `scheduled:date`, `author:select`, `updated:date`                                                                                                                                         |
| Administrators | `name:text`, `email:text`, `role:select`, `status:select`, `mfa:select`, `lastLogin:date`                                                                                                                                                                  |
| Audit          | `id:identifier`, `actor:select`, `action:select`, `company:text`, `target:text`, `timestamp:date`, `details:text`                                                                                                                                          |
| Settings       | `setting:text`, `current:text`, `capability:select`, `state:select`, `updated:date`                                                                                                                                                                        |

For every field above, the data source is the local demo fixture, the API mapping is unset, the
default is no predicate, the required permission is unset, and the implementation status is
client-side mock filtering only. No field has been mapped to the proposed 87-table schema. Fields
with unsafe values are excluded from URL state and saved-view snapshots; sensitive routes do not
put search text in URLs. The schema also supports an optional default value, dependency, unit,
financial marker, permission label, API field and capability marker, but these are populated only
where the source data supports them.

### Supported filter semantics

- Text fields: contains, does not contain, equals, does not equal, starts with, ends with, empty,
  and not empty.
- Identifier fields: equals, does not equal, in list, not in list, empty, and not empty.
- Single select fields: is, is not, empty, and not empty. Multi-select fields: any of, none of,
  empty, and not empty.
- Dates: on, before, after, between, today, yesterday, last N days, next N days, this month, last
  month, empty, and not empty. N must be an integer from 1 to 3650.
- Numeric fields: equals, does not equal, greater than, at least, less than, at most, between,
  empty, and not empty. Currency fields expose equals/greater/less/between and empty operators;
  sample amounts compare exact integer minor units and accept at most two decimal places.
- Percentage fields: above, below, between, empty, and not empty.
- Top-level groups combine with AND. Within a group, direct conditions and child groups use that
  group's AND/OR choice. The drawer allows 3 levels, 8 groups, and 24 conditions.
- Search is an explicit field list per route. Search fields do not include arbitrary object values.
- Sort supports up to three keys from allowlisted, visible columns. Page sizes are 5, 10, 25, and 50.
- Chips remove one condition or quick/search filter; Clear all resets filters and search.
- CSV exports selected matching rows, the current page, or all matching rows, using visible
  columns and formula-safe cell escaping.

## URL state, saved views, and detail tabs

List route search state is reflected in the URL for low-sensitivity resources. Raw search and
unsafe field values are omitted on identity, billing, payment, subscription, usage, operations,
support, administrator, and audit routes. Categorical and date filters are accepted only
when the route schema allows them. Invalid fields and operators are dropped during parsing. Browser
Back/Forward restores list filter state. Invalid or unsafe nested URL payloads are rejected as a
whole, so dropping an invalid branch cannot silently broaden an OR group.

Saved views are personal browser-local `localStorage` entries scoped to a resource route. They are
not shared, backed up, or synchronized across devices. Sensitive search text and unsafe field
values are not stored in those views. Suggested demo filters are available for active Business-plan
companies, failed provisioning jobs, renewals due in 30 days, overdue invoices, exceeded usage,
unassigned tickets, and recent audit events. Each preset
uses fields and values that exist in the local fixtures; presets are not live operational queries.

Seven detail routes have contextual list filters only where a tab contains related mock rows:

| Detail route | Filtered related tabs                                                                |
| ------------ | ------------------------------------------------------------------------------------ |
| Company      | Provisioning history, billing history, support history, audit history                |
| Plan         | Subscriptions                                                                        |
| Subscription | Invoices, payments                                                                   |
| Invoice      | No related collection; local printable preview only                                  |
| Payment      | No related collection                                                                |
| Job          | No related collection; timeline/attempt metadata preview                             |
| Ticket       | No related grant collection                                                          |

Related searches use a small metadata allowlist, with optional status, assignee/operator, and
from-date controls when those fields exist. The parent row selection is applied before filters.
Related filters are temporary component state and are not URL-shared or saved.

The prototype joins some related rows using display names. A production API must use immutable
record IDs and enforce the parent scope in the server query before applying filter predicates.

## Required API and data mapping

No platform filter endpoint, API DTO, authorization rule, or approved platform schema is currently
available. The following are resource mapping needs for a future API contract, not approved table
names:

| UI resource                                                                           | Future server-side source needed                                                        | Required contract                                                                                                              |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Companies, identities                                                                  | Tenant records, memberships, identity references                                        | Authorized, paginated results; stable IDs; tenant-safe membership projection                                                   |
| Provisioning, jobs, health, backups                                                   | Provisioning jobs, worker queue, monitoring providers, backup provider                  | Sanitized operational fields; provider timestamps; verified health state; no arbitrary error data                              |
| Modules, plans, templates, rollouts, settings                                         | Versioned platform catalogs/configuration                                               | Versioned identifiers, validated filter fields, auditable operator changes                                                     |
| Subscriptions, invoices, payments, usage, analytics                                   | Platform subscription billing and metering                                              | Separate SaaS billing from tenant sales; currency-aware exact amounts; reconciliation provenance; defined time windows/cohorts |
| Tickets, administrators, audit, announcements | Platform support, identity, audit, and announcement records | Server authorization; minimal field projections; immutable audit events; no credentials. Announcements persist; email delivery is not connected. |

Production filtering must be validated and authorized by the backend. The API should accept a
versioned filter DTO with allowlisted field/operator combinations, enforce company/operator scope,
apply stable pagination and sorting, and return validated result metadata. Never pass client field
names into SQL identifiers. Audit/security/support search terms and PII should not be copied into
shareable URLs or unencrypted shared view storage.

The approved project references currently lack the detailed product blueprint, UI/UX specification,
legacy archive, database schema and ER diagram. Confirm names, relationships, permissions,
retention, metrics, and query behavior against those sources before defining endpoint or table
contracts.

## Verification

Behavioral unit coverage lives in `frontend/admin/src/features/platform/filtering.test.ts`.
The shared browser UI remains a static demo, so successful filter interactions do not prove API,
authorization, tenant isolation, or production data behavior.

Before the recent section removals, browser checks on 2026-11-30 covered the dashboard, analytics,
all 24 resource directories, and seven detail routes, plus desktop, tablet-width, and 390px mobile
layouts. Interaction checks covered nested AND/OR groups,
a suggested preset, selected-row export state, URL hydration and Back restoration, dashboard
cohort drilldown, and related-record filtering. Checked viewports had no page-level horizontal
overflow. The browser reported no console errors or warnings. Admin lint and typecheck passed, as
did all nine focused filter-engine tests. Payments and System Health were rechecked individually
and both rendered their filter controls and tables. Next.js production compilation succeeded, but
the full build stopped when its TypeScript worker could not spawn (`spawn EPERM`); standalone
typecheck passed separately. These checks cover only the static demo and do not verify API,
authorization, tenant isolation, or live data behavior.

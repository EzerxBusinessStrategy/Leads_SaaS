# Super Admin Filtering Capability Matrix

## Scope and data status

This matrix describes the local interface implemented in `frontend/admin`. It filters the
fictional TypeScript records in `frontend/admin/src/features/platform/data.ts`; it does not call
an API, authenticate an operator, authorize a request, or read Supabase. These controls are a
reviewable UI prototype, not operational filters over live customer data.

The admin prototype has 20 top-level routes: dashboard, analytics, and 18 resource directories.
The filter definitions are explicit per resource in `filtering.ts`. Search only checks the
listed search fields, and filter fields/operators are validated against that route's allowlist.
No SQL is generated in the browser.

## Route matrix

| Route                         | Quick controls                                                              | Advanced fields                                                                                                                                                                         | Data capability and limitations                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/super-admin`                | Registration period; plan; lifecycle; billing interval; subscription cohort | Dashboard controls, custom date range                                                                                                                                                   | Derived from fictional company/subscription rows. INR is the only currency shown. Health and action-center items are not filtered; no telemetry is connected.              |
| `/super-admin/analytics`      | Registration period; plan; lifecycle; billing interval; subscription cohort | Analytics controls, custom date range                                                                                                                                                   | Aggregates sample companies, subscriptions and usage. Churn, conversion history, and time-series chart points are unavailable or illustrative.                             |
| `/super-admin/companies`      | Lifecycle; plan                                                             | Company; tenant ID; workspace slug; owner; plan; lifecycle; registration/renewal dates                                                                                                 | Direct mock tenant metadata. No tenant business records.                                                                                                                   |
| `/super-admin/provisioning`   | Status; job type; company                                                   | Job ID; job type; company; status; attempts; queued date; duration; sanitized error                                                                                                     | Static provisioning summaries; job actions remain previews.                                                                                                                |
| `/super-admin/identities`     | Identity status; company role                                               | Name; email; identity reference; status; membership count; company role; last active                                                                                                    | Static identity references; no identity provider or live membership lookup. Search text is excluded from URLs and saved views.                                             |
| `/super-admin/modules`        | Category; availability                                                      | Module; key; category; description; availability; dependencies; eligible plans                                                                                                          | Static capability catalog.                                                                                                                                                 |
| `/super-admin/plans`          | Status; billing interval                                                    | Plan; version; indicative price (INR); billing interval; storage; email limit; status                                                                                                   | Illustrative unapproved plan metadata. Prices are not offers or billing inputs.                                                                                            |
| `/super-admin/subscriptions`  | Lifecycle; plan; billing interval                                           | Subscription ID; company and derived company lifecycle/registration date; plan/version; interval; amount (INR); lifecycle; billing period; renewal date; provider; cancel-at-period-end | Static SaaS subscription metadata joined to fictional company rows; provider events and billing state are not verified. Search text is excluded from URLs and saved views. |
| `/super-admin/billing`        | Invoice state; currency                                                     | Invoice number; company; subscription; currency; total/paid amount (INR); due date; invoice state; provider reference                                                                   | Static SaaS invoice examples, not issued invoices. Search text is excluded from URLs and saved views.                                                                      |
| `/super-admin/payments`       | Payment state; currency                                                     | Transaction; company; invoice; provider; amount (INR); currency; state; payment date; provider reference                                                                                | Static transaction metadata; no payment/refund operation. Search text is excluded from URLs and saved views.                                                               |
| `/super-admin/usage`          | Plan; reported threshold                                                    | Company; plan; storage; email/API usage; billing period; threshold                                                                                                                      | Illustrative usage summaries, not metered values. Search text is excluded from URLs and saved views.                                                                       |
| `/super-admin/health`         | None                                                                        | Service name only                                                                                                                                                                       | Service telemetry is unavailable; uptime, latency, errors, and health state cannot be filtered as real observations.                                                       |
| `/super-admin/incidents`      | Status; severity                                                            | Incident; severity; service; status; detected date; impact; assigned operator                                                                                                           | Fictional incident examples; monitoring integration is absent. Search text is excluded from URLs and saved views.                                                          |
| `/super-admin/backups`        | None                                                                        | Backup; created date; scope; provider status; retention; recovery readiness; evidence                                                                                                   | Provider status is unavailable; no restore or verification operation exists.                                                                                               |
| `/super-admin/tickets`        | Status; assignee; category; company                                         | Ticket; subject; company; opened by; assignee; status; opened/closed dates; category                                                                                                    | Static support metadata; not a live support queue. Search text is excluded from URLs and saved views.                                                                      |
| `/super-admin/support-access` | Grant status; operator                                                      | Grant; ticket; company; operator; customer approver; approved scope; expiry; status                                                                                                     | Static grant examples only; no impersonation or tenant access. Search text and grant details are excluded from URLs and saved views.                                       |
| `/super-admin/announcements`  | State; type                                                                 | Announcement; type; audience; status; scheduled/updated dates; author                                                                                                                   | Static publication examples; no delivery service is connected.                                                                                                             |
| `/super-admin/administrators` | Status; role; MFA                                                           | Administrator; email; role; status; MFA; last login                                                                                                                                     | Mock operator directory; no authentication or MFA integration. Search text is excluded from URLs and saved views.                                                          |
| `/super-admin/audit`          | Action                                                                      | Event reference; actor; action; company; target; event date; sanitized detail                                                                                                           | Static read-only audit examples, not an authoritative audit trail. Search text is excluded from URLs and saved views.                                                      |
| `/super-admin/settings`       | Availability; configuration state                                           | Setting; current value; availability; configuration state; updated date                                                                                                                 | Proposed/integration-dependent setting inventory; controls are not persisted.                                                                                              |

### Field-level contract

The field keys and types below are the complete inventory declared in `filterSchemas`. A `†`
marks a related-entity display value and `[multi]` marks a multi-value field. Unless marked
related, fields are direct values from local fictional rows in `frontend/admin/src/features/platform/data.ts`.

| Page           | Filter field inventory (`key:type`)                                                                                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard      | `registrationRange:select`, `dateFrom:date`, `dateTo:date`, `planFilter:select`, `lifecycleFilter:select`, `intervalFilter:select`, `cohortFilter:select`                                                                                                  |
| Analytics      | `period:select`, `dateFrom:date`, `dateTo:date`, `planFilter:select`, `lifecycleFilter:select`, `intervalFilter:select`, `cohortFilter:select`                                                                                                             |
| Companies      | `company:text`, `tenant:identifier`, `slug:text`, `owner:text`, `plan:select`, `status:select`, `registered:date`, `renewal:date`                                                                                                                        |
| Provisioning   | `id:identifier`, `type:select`, `tenant:text†`, `state:select`, `attempts:number`, `queued:date`, `duration:text`, `error:text`                                                                                                                            |
| Identities     | `name:text`, `email:text`, `identity:identifier`, `status:select`, `companies:text`, `membership:select`, `lastSeen:date`                                                                                                                                  |
| Modules        | `module:text`, `key:text`, `category:select`, `description:text`, `availability:select`, `dependencies:text`, `plans:select[multi]`                                                                                                                        |
| Plans          | `plan:text`, `version:text`, `price:number (INR)`, `billing:select`, `storage:number`, `email:number`, `status:select`                                                                                                                                     |
| Templates      | `template:text`, `category:select`, `modules:select[multi]`, `pipeline:text`, `workflow:text`, `fields:text`, `approval:text`, `version:text`, `status:select`                                                                                             |
| Rollouts       | `feature:text`, `featureId:identifier`, `stage:select`, `audience:select`, `plans:select[multi]`, `selected:text†`, `percent:number (%)`, `state:select`, `updated:date`                                                                                   |
| Subscriptions  | `id:identifier`, `company:select†[multi]`, `companyStatus:select†`, `companyRegistered:date†`, `plan:select`, `version:select`, `interval:select`, `amount:number (INR)`, `status:select`, `period:text`, `renewal:date`, `provider:text`, `cancel:select` |
| Billing        | `number:identifier`, `company:select†[multi]`, `subscription:identifier†[multi]`, `currency:select`, `total:number (INR)`, `paid:number (INR)`, `due:date`, `status:select`, `provider:identifier`                                                         |
| Payments       | `transaction:identifier`, `company:select†[multi]`, `invoice:identifier†[multi]`, `provider:select`, `amount:number (INR)`, `currency:select`, `status:select`, `date:date`, `providerRef:identifier`                                                      |
| Usage          | `company:text†`, `plan:select`, `storage:number`, `email:number`, `api:number`, `period:select`, `alert:select`                                                                                                                                            |
| Health         | `service:text`                                                                                                                                                                                                                                             |
| Jobs           | `id:identifier`, `type:select`, `tenant:select†[multi]`, `state:select`, `attempts:number`, `queued:date`, `duration:text`, `error:text`                                                                                                                   |
| Incidents      | `title:text`, `severity:select`, `service:select`, `status:select`, `detected:date`, `impact:text`, `owner:select`                                                                                                                                         |
| Backups        | `backup:text`, `created:date`, `scope:select`, `status:select`, `retention:text`, `recovery:select`, `source:text`                                                                                                                                         |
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
unassigned tickets, expired support grants, major incidents, and recent audit events. Each preset
uses fields and values that exist in the local fixtures; presets are not live operational queries.

Seven detail routes have contextual list filters only where a tab contains related mock rows:

| Detail route | Filtered related tabs                                                                |
| ------------ | ------------------------------------------------------------------------------------ |
| Company      | Provisioning history, billing history, support history, access grants, audit history |
| Plan         | Subscriptions                                                                        |
| Subscription | Invoices, payments                                                                   |
| Invoice      | No related collection; local printable preview only                                  |
| Payment      | No related collection                                                                |
| Job          | No related collection; timeline/attempt metadata preview                             |
| Ticket       | Related access grants                                                                |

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
| Provisioning, jobs, incidents, health, backups                                        | Provisioning jobs, worker queue, incident and monitoring providers, backup provider     | Sanitized operational fields; provider timestamps; verified health state; no arbitrary error data                              |
| Modules, plans, templates, rollouts, settings                                         | Versioned platform catalogs/configuration                                               | Versioned identifiers, validated filter fields, auditable operator changes                                                     |
| Subscriptions, invoices, payments, usage, analytics                                   | Platform subscription billing and metering                                              | Separate SaaS billing from tenant sales; currency-aware exact amounts; reconciliation provenance; defined time windows/cohorts |
| Tickets, support access, administrators, audit, announcements | Platform support, identity, access grant, audit, and notification services | Server authorization; minimal field projections; scoped support grants; immutable audit events; no credentials                 |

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

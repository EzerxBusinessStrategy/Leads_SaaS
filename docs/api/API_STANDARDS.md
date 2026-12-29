# API standards

The NestJS API is the single backend boundary for web apps. Planned business endpoints use the
/api/v1 prefix. `GET /health` reports process liveness only. `GET /api/v1/platform/status` is the
authorized Super Admin health report.

## Requests and responses

- Validate all path, query, body, header, and file input at runtime.
- Use stable resource names, explicit pagination, consistent filtering, and documented sorting.
- Return a consistent success shape and error shape; do not expose stack traces, SQL, or secrets.
- Publish OpenAPI from the actual controllers and contracts; do not document unimplemented routes.
- Treat retries carefully. Use idempotency for financial writes and externally retried commands.

## Authorization

Authenticate the user, resolve verified tenant membership, check permissions and subscription
entitlements, and only then execute the use case. Never use a client-supplied tenant ID, role, or
entitlement as proof. Keep platform APIs separately authorized.

## Data and errors

Controllers handle HTTP concerns. Use cases own business behavior. Persistence stays inside the
owning domain. Use centralized exception mapping for validation, unauthorized, forbidden, not
found, conflict, and unexpected failures. Include a correlation ID in safe logs.

## Files and jobs

Authorize upload and download requests; use private storage and expiring access. Validate job
contracts and tenant identity before queueing. Queue payloads are untrusted input at worker
boundaries.

Implemented platform routes, in addition to /health, are platform administrator sign-in,
`GET /api/v1/platform/dashboard`, `GET /api/v1/platform/tenants`,
`POST /api/v1/platform/tenants`, and `PATCH /api/v1/platform/tenants/:id`. The dashboard and tenant
directory return counts and lists from `platform.tenants` and `platform.tenant_admins`.
`GET /api/v1/platform/provisioning` requires a Super Admin session and returns `{ jobs: [...] }` for
the Onboarding & Provisioning directory. Each job includes an operator `jobCode` such as
`JOB-000001` that advances automatically as jobs are created, plus an internal `id`. Each job is
tied to a real company and covers register company, create administrator, first password change,
and activate workspace. Waiting jobs stay open until the tenant administrator changes the
temporary password.
`POST /api/v1/platform/provisioning/:id/retry` re-checks a waiting or failed job against the live
administrator record using the internal UUID `id`. Persistence needs migration `0010`.
`GET /api/v1/platform/identities` requires a Super Admin session and returns `{ identities: [...] }`
for the Identity Directory. Each row is a tenant administrator login from `platform.tenant_admins`
joined to its company in `platform.tenants`, with Auth status and last sign-in when linked.
Membership count is currently always one administrator per company. Migration `0011` adds
`platform_list_identities`, which is applied on the hosted project. If that RPC is unavailable the API uses a service-role fallback over the same
tables and Auth Admin lookups.
`GET /api/v1/platform/subscriptions` requires a Super Admin session and returns `{ subscriptions: [...] }`
mapped from stored tenant commercial fields: plan, billing interval, amount, lifecycle, and renewal.
Each row uses a professional subscription ID such as `SUB-000001`, linked to the company UUID and
tenant ID. Search on Subscriptions or Companies matches either identifier. There is no separate
subscriptions table; creating a company creates its subscription. Stored `subscription_code` values
are assigned by `packages/database/migrations/0013_platform_subscription_codes.sql`, which is
applied on the hosted project.
`GET /api/v1/platform/invoices` requires a Super Admin session and returns `{ invoices: [...] }`
for the Billing & Invoices directory. Each company gets one current platform subscription invoice
built from stored tenant and billing details: invoice number such as `INV-000001`, operator tenant
ID, subscription ID, plan, interval, amount, paid amount, due date, and status. A generated
invoice is recorded as Paid, with paid amount equal to the invoice total. These are CRMS
SaaS invoices, not tenant customer tax invoices. Amounts are integer paise. Annual invoices use
twelve times the stored monthly amount. Dates are ISO timestamps; Super Admin screens format them
in IST with date and time. `GET /api/v1/platform/invoices/:id` returns `{ invoice, html, template }`
with the generated document. `GET /api/v1/platform/invoices/:id/download` returns the same HTML as
an attachment. `POST /api/v1/platform/invoices/:id/send` accepts `{ email }` and sends the generated
invoice when `RESEND_API_KEY` and `INVOICE_FROM_EMAIL` are configured; otherwise it returns 503.
`GET` and `PATCH /api/v1/platform/invoice-template` read and save the Super Admin invoice layout:
logo data URL, header, footer, address, tax ID, payment terms, notes, accent color, and invoice
prefix. `packages/database/migrations/0014_platform_subscription_invoices.sql` is applied on the
hosted project, so the template and current invoice rows persist.
`GET /api/v1/platform/setting-sections` returns `{ sections: [...] }` for the five typed sections
(`profile`, `branding`, `invoice_rules`, `billing_policy`, `usage_thresholds`); a section never saved
is returned with defaults and `version` 0. `PATCH /api/v1/platform/setting-sections/:key` takes
`{ values, expectedVersion }`, validates the section at runtime, and returns `{ section }` with the
next version; a stale version returns 409. Writes require a platform writer and are audited without
the saved values. `GET /api/v1/platform/public-branding` is unauthenticated and returns only
display fields for the sign-in screen. Settings do not store secrets or tenant business records.
Migration `0028` is applied on the hosted project (`platform.setting_sections`).
`GET /api/v1/platform/tenants` requires a Super Admin session and returns `{ tenants: [...] }` for
the Companies directory, including the unique tenant `id` primary key, the operator tenant ID
`tenantCode`, company `name`, and optional `industry`. The operator Tenant ID is `0000271` and
the same value is shown on Subscriptions. Migration `0009` is applied on the hosted project, so
those codes are stored. Registration `from`/`to` filters are IST
calendar dates. Creating a tenant assigns the UUID primary key and a unique `tenantCode`
such as `0000271` automatically. The code keeps `27` fixed, increments the ones place from `1` to
`9`, then advances the digits to the left of `27` and continues that way. The same create also
makes a tenant administrator Auth account from the temporary password supplied by Super Admin,
and returns those IDs and the password once. The create request
does not accept a client-supplied tenant ID or tenant code. Company routes accept either the UUID
primary key or the short tenant code.
`PATCH /api/v1/platform/tenants/:id` updates optional industry metadata for that company.
`GET` and `PATCH /api/v1/platform/tenants/:id/entitlements` read and replace the workspace module
and page grants for that company. Super Admin Modules & Features uses those routes for the tenant
access editor; the module table itself is the live workspace capability catalog. Migration `0006`
is applied on the hosted project. `GET /api/v1/tenant/entitlements` returns the same
grants for the signed-in tenant administrator and does not accept a client tenant id.
`GET /api/v1/platform/backups` requires a Super Admin session and returns live recovery scopes, backup jobs, retention policy, and a recovery summary. `POST /api/v1/platform/backups` creates an on-demand logical platform catalog snapshot. `GET /api/v1/platform/backups/:id` returns one job without secrets. `GET /api/v1/platform/backups/:id/download` downloads the snapshot JSON. `POST /api/v1/platform/backups/:id/verify` recomputes the checksum and compares live counts. `POST /api/v1/platform/backups/:id/restore` with `{ mode: "drill" }` runs a restore drill. `{ mode: "request", confirmation: "RESTORE" }` records a production restore request and leaves production data unchanged. `PATCH /api/v1/platform/backups/policy` updates schedule, retention, RPO, and RTO. Migration `0018` is applied on the hosted project, so job history persists in `platform.backup_jobs`.
`GET /api/v1/platform/usage` lists the saved IST-month storage, email, and API totals for every
company, including operator tenant ID, subscription ID, storage measurement time, and tracking
events. `GET /api/v1/platform/tenants/:id/usage` returns the same saved totals and events for one
company. These reads do not remasure storage. The worker collects storage every 45 minutes IST
through a Supabase job and `platform_collect_tenant_usage()`. `GET /api/v1/tenant/usage` returns
the signed-in tenant's own saved totals and does not accept a client tenant id. Authenticated
tenant workspace requests increment that company's API count, except the entitlement refresh poll.
Email sends increment only through the metered email recorder.
`packages/database/migrations/0016_platform_tenant_usage_events.sql` stores those tracking events
and is applied on the hosted project.
`packages/database/migrations/0017_platform_usage_collection.sql` stores the collection jobs and
is applied on the hosted project. Hosted usage reads return the saved snapshot.
`packages/database/migrations/0019_platform_usage_enqueue_slot.sql`,
`packages/database/migrations/0020_platform_usage_rpc_parameters.sql`, and
`packages/database/migrations/0021_platform_usage_enqueue_conflict.sql` are applied follow-ups that
keep `platform_enqueue_usage_collect(slot)` callable from PostgREST and qualify colliding
`tenant_id` references in usage-event reads.
`GET /api/v1/platform/tenants/:id/billing` returns that company's stored subscription billing
details: tenant ID, subscription ID, plan, interval, amount, currency, status, owner, administrator,
opened date, renewal date, and recorded history events. Issued platform invoices are listed when
the company has a live subscription invoice, including paid amount, issued time, period, and due
time. Platform payments list that company's live settlement records, including provider, reference,
and occurrence time. `GET /api/v1/platform/payments` returns one settlement record per platform
invoice. A generated invoice produces a Paid payment. The API accepts a stored `Succeeded` status
and returns it as Paid.
`packages/database/migrations/0015_platform_subscription_payments.sql` is applied on the hosted
project, so those rows persist in `platform.subscription_payments`.
`GET /api/v1/platform/payments/:id` returns one record by payment code or invoice number.
`GET /api/v1/platform/tickets` requires a Super Admin session and returns `{ tickets: [...] }`
for the Support Tickets queue. Each row uses an operator ticket code such as `TKT-000001`, the
company, category, priority, requester, assignee, status, and IST-ready timestamps.
`POST /api/v1/platform/tickets` creates a ticket for a company resolved on the server from the
selected company key. The body includes subject, description, category, priority, requester name,
and requester email. `GET /api/v1/platform/tickets/:id` returns `{ ticket }` with append-only
history. `PATCH /api/v1/platform/tickets/:id` updates status, assignee, priority, or adds a note.
Closed tickets can reopen to open. Resolved tickets can close or reopen. These routes do not
return tenant business records. Migration `0022` is applied on the hosted project.
`GET /api/v1/platform/announcements` requires a Super Admin session and returns
`{ announcements: [...] }`. Each row uses an operator code such as `ANN-000001`, title, message,
type, audience, status, author, and IST-ready timestamps. Audience is all companies, one company,
or one plan. `POST /api/v1/platform/announcements` creates a draft, scheduled, or published notice.
Company audience resolves the company on the server. Schedule times must be in the future.
`GET /api/v1/platform/announcements/:id` returns `{ announcement }`.
`PATCH /api/v1/platform/announcements/:id` updates content, audience, schedule, or state. Draft and
scheduled notices can be edited. Published notices can be archived. Archived notices can return to
draft. Publishing stores the platform record. Email and tenant inbox delivery are not connected.
These routes do not return tenant business records. Migration `0023` is applied on the hosted
project.
`GET /api/v1/platform/administrators` requires a platform administrator session and returns
`{ administrators, roles, viewer }`. Each row uses an operator code such as `ADM-000001`, name,
email, role, status, MFA enrollment, and IST-ready timestamps. Roles are Super Admin, Technical
Administrator, and Auditor. Super Admin can invite with `POST /api/v1/platform/administrators`.
The invite creates a platform Auth account and returns the temporary password once.
`GET /api/v1/platform/administrators/:id` returns `{ administrator, roles }`.
`PATCH /api/v1/platform/administrators/:id` changes name, role, or status. Auditors cannot change
platform records. Only Super Admin can invite operators or change roles. Platform administrators
do not receive tenant business records. Migration `0024` is applied on the hosted project.
`GET /api/v1/platform/audit` requires a platform operator session and returns `{ events, total, limit }`
for the Audit Logs directory. Each row uses an operator code such as `EVT-000001`, the actor,
action, company, target, IST-ready timestamp, and sanitized detail. Platform-scoped events use
company `Platform`. The list is newest first and capped at 2,000 events. Passwords, tokens, and
tenant business records are not returned. Migration `0025` is applied on the hosted project.
`GET /api/v1/platform/tenants/:id/support` returns that company's recorded support tickets only.
Ticket IDs are the operator codes. The list is empty until tickets exist for the tenant.
`GET /api/v1/platform/tenants/:id/audit` returns paginated audit events for that company, newest
first. Query `page` starts at 1 and `pageSize` defaults to 10 with a maximum of 50. Events include
the IST-ready timestamp, actor, action, target, and detail. Passwords and tokens are not logged.
`GET /api/v1/platform/status` requires a Super Admin session and returns `{ services, tone,
notifications, tenants }`. Each service row includes name, endpoint, status (`Healthy`, `Degraded`,
or `Down`), severity (`healthy`, `warning`, or `severe`), latency in milliseconds, IST-ready
`checkedAt`, and an `issue` string. Healthy rows use `issue: "None"`. Warning rows are milder
problems such as missing optional email or billing credentials or unused Redis. Severe rows are failures of APIs, PostgreSQL, Auth, or storage. The
report probes process liveness, Super Admin and tenant routes, invoice source data, stored
payments, usage RPC results, the invoice template, Auth, and object storage. Invoice and payment
health checks do not rewrite stored rows. Usage health calls the same usage RPC as the usage
page. Issue text does not include secrets, SQL, stack traces, or personal data. Header status
is green when every check is healthy, red when any check is severe, and orange otherwise.

Tenant quotations use `GET/POST /api/v1/tenant/quotations`, `PATCH/DELETE /api/v1/tenant/quotations/:code` for drafts, `POST .../quotations/:code/status`, and `POST .../quotations/:code/proforma-decision`. List query `bucket=drafts|issued` separates drafts from sent quotations. Draft edit and delete require migration `0045`, which is written and not applied.

`GET /api/v1/tenant/search?q=` requires a tenant administrator session and returns `{ query, results }` for the header workspace search. The API resolves the tenant from the verified session, searches only modules granted to that company, and ranks matching pages, settings and live records. Query text is required, trimmed, and limited to 80 characters.

`GET /api/v1/tenant/customers` requires a tenant administrator session and the `customers` module and returns `{ accounts, contacts, catalog }`. After migration `0049`, accounts include every non-deleted lead (`LD-`) with a nested `lead` object, contacts include that lead's person (`LC-`) with the same lead details, and catalog includes stored items plus products and services written when a quotation is Accepted. Create and patch routes exist for accounts, contacts, and catalog items. Lead-backed `LD-` and `LC-` rows are read from leads and are not patched through the customer update routes. Tenant identity comes from the verified session.
`GET /api/v1/tenant/workspace-settings` requires a signed-in company session and returns organization name, email, region, currency, and display name. `PATCH` requires the company administrator.
`GET /api/v1/tenant/workspace-appearance` returns the company theme and which brand images exist. `PATCH` saves the theme. `GET/POST /api/v1/tenant/workspace-appearance/assets/:kind` reads or replaces a logo, favicon, or background image. `GET/PATCH /api/v1/tenant/lead-pipeline` reads and saves ordered lead stages. `GET /api/v1/tenant/workspace-templates` lists quotation, outreach, receipt, and follow-up templates. `PATCH /api/v1/tenant/workspace-templates/:key` saves one template. Reads require a signed-in company session. Writes require the company administrator. Migration `0053` was applied on 2026-12-29.
`GET/POST /api/v1/tenant/admin/users` and `PATCH /api/v1/tenant/admin/users/:id` require the company administrator. Create stores a hashed password and granted feature paths. The employee can then sign in with that email and password.
`GET /api/v1/tenant/admin/logs` requires the company administrator and returns `{ events, total, limit, offset, actors, actions }` from that company's `platform.audit_events`. Query filters are `q`, `actor`, `module`, `action`, `from`, `to`, and `timezone`; paging uses `limit` (default 25, max 100) and `offset`. Migration `0051` was applied on 2026-12-29, so filters and pages run against the full company history.
`GET /api/v1/tenant/admin/api-logs` requires the company administrator and returns `{ events, total, limit, offset, actors, methods }` from that company's `platform.tenant_api_request_logs`. Each event includes method, path, status code, duration, actor, and time. Query filters are `q`, `actor`, `method`, `status` (`success`, `error`, `4xx`, `5xx`, or a three-digit code), `from`, `to`, and `timezone`; paging uses `limit` and `offset`. Migration `0054` was applied on 2026-12-29.
`GET /api/v1/tenant/signatures` returns the company's PNG stamps to any signed-in member. Preview data URLs are compacted so stored base64 newlines do not break browser images. `POST /api/v1/tenant/signatures`, `PATCH .../signatures/:id/default`, and `DELETE .../signatures/:id` require the company administrator.
`GET/POST /api/v1/tenant/support`, `GET /api/v1/tenant/support/:code`, and `POST /api/v1/tenant/support/:code/replies` use the live `platform.support_tickets` queue for the signed-in company only. Company admins and employees raise those tickets to Super Admin from the workspace help center.
`GET /api/v1/public/complaints/:slug` returns the company name for the public lead complaint page. `POST /api/v1/public/complaints/:slug` opens a tenant complaint and requires the lead ID (`LD-000001`). `POST .../status` and `POST .../replies` require the complaint number, the same lead ID, and the email used on that complaint. These routes do not take a tenant ID from the client.
`GET /api/v1/tenant/complaints` returns `{ complaints, intakePath }` for the signed-in company. `GET/PATCH /api/v1/tenant/complaints/:code` and `POST .../replies` let company users resolve lead complaints. Super Admin platform tickets stay on the separate support queue. Lead complaint persistence uses migration `0052`, applied on 2026-12-29.

`GET /api/v1/tenant/reports/:section` requires a tenant administrator session and the `reports` module. `:section` is `leads`, `sales`, `payments`, `customers` or `geography`. The API resolves the tenant from the verified session, loads only the live sources that section needs and that the company is granted, and returns `{ section, generatedAt, timezone, currency, availability, truncated, leads, payments, quotations, proformas, taxInvoices }`. Recycled leads are omitted. Commercial documents are paged up to 2,000 rows per source.

Tenant workspace
sign-in uses `POST /api/v1/tenant/auth/password`. The API looks up `platform.tenant_admins`, then
`platform.tenant_users`, by email and verifies the stored scrypt password hash. Successful sign-in
issues opaque session tokens stored as hashes in `platform.tenant_admin_sessions`. `GET /api/v1/tenant/auth/me`
returns the signed-in role and, for employees, the granted feature paths. A first session with
`mustChangePassword` must change that password through `POST /api/v1/tenant/auth/password-change`.
These routes do not include tenant business records or invented billing totals.

# Implementation status

Status reflects files in this repository as of 2026-12-08.

## Implemented foundation

- pnpm workspace and Turborepo root configuration.
- Minimal Next.js App Router shells for website, workspace, and platform admin.
- NestJS API shell with GET /health, schema-validation pipe, Swagger at /api/docs, and one focused
  unit test.
- Separate Node.js worker that claims Supabase usage-collection jobs. Redis and BullMQ are unused
  for this collector because BullMQ requires Redis.
- Shared Radix-based UI button, shadcn/ui-compatible package config, design tokens, Zod schemas,
  API health client, types, utilities, and config.
- PostgreSQL pg pool, ordered SQL migration runner, localhost-by-default migration guard, and
  development seed runner.
- Supabase CLI pinned at 3.4.0 and local CLI configuration initialized. The selected hosted project
  is `dsrkpowffwtmfcwelkwa`. Hosted platform migrations include `0001` through `0028`.
  `0024` stores platform administrators, `0025` stores operator audit codes and the Audit Logs
  directory, `0026` fixes bootstrap administrator lookup, `0027` stored an unused name/value settings directory, and `0028` replaces it with typed,
  versioned settings sections.
  The application shells still do not connect to PostgreSQL directly.
- Future-only Compose definitions for PostgreSQL, Redis, and optional object storage; they are not
  part of local setup and current apps do not connect to these services.
- Root architecture, engineering, product, database, API, UI, and local-development docs.
- Tenant workspace frontend for admin and employee sign-in, creating users with module
  visibility assignments, and tenant-scoped Theme & Branding settings. Appearance drafts can still
  be previewed in the browser before save.
- Organization name, email, region, currency, and display name persist through
  `GET/PATCH /api/v1/tenant/workspace-settings`. Subdomain stays the company slug. Module grants
  stay Super Admin entitlements. Order-workflow settings remain API-backed. Appearance, lead
  stages, and templates use `GET/PATCH /api/v1/tenant/workspace-appearance`,
  `GET/PATCH /api/v1/tenant/lead-pipeline`, and `GET/PATCH /api/v1/tenant/workspace-templates`.
  Migration `0053` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29. Until a
  company saves, those routes return the current defaults. Billing & audit
  reads the signed-in plan, renewal, tenant usage, workspace user count, and company audit events.
- Super Admin Modules & Features lists the live workspace capability catalog from
  `tenantWorkspaceModules` and edits per-company grants through
  `GET`/`PATCH /api/v1/platform/tenants/:id/entitlements`. Cookie mirroring remains for open
  workspace tabs; authorization is server-side.
- Super Admin platform dashboard reads company and tenant-administrator rows from PostgreSQL
  through `GET /api/v1/platform/dashboard`. The Companies directory reads the same tenant records
  through `GET /api/v1/platform/tenants` and applies search, lifecycle, plan, and advanced filters
  to those live rows. Onboarding & Provisioning reads live company setup jobs through
  `GET /api/v1/platform/provisioning`. Hosted project `dsrkpowffwtmfcwelkwa` has
  `packages/database/migrations/0010_platform_tenant_provisioning.sql` applied. Jobs persist with
  sequential codes `JOB-000001`, `JOB-000002`, and so on, and retry can refresh waiting or failed
  UUID job rows. Identity Directory reads live tenant administrator login identities through
  `GET /api/v1/platform/identities`. Migration `0011_platform_list_identities.sql` is applied on
  that hosted project; the API fallback still uses the same tables if the RPC is unavailable.
  The UUID `platform.tenants` primary key stays internal. The operator Tenant
  ID is the unique code `0000271`, `0000272`, and so on, assigned automatically when Super
  Admin creates the company. `27` stays fixed, the ones place counts from `1` to `9`, then the
  digits left of `27` advance. Companies search and portal search match that tenant ID.   The short codes are stored by
  `packages/database/migrations/0009_platform_tenant_codes.sql`, which is applied on the hosted
  project. Company drawers and company detail no longer include a Preview action.
  Company Subscription shows the stored plan, billing interval, monthly amount, status, and renewal.
  Company Billing History reads the same stored tenant billing details through
  `GET /api/v1/platform/tenants/:id/billing`, including owner, administrator, opened and renewal
  dates, and recorded subscription events. Issued platform invoices are listed for that company.
  Platform payments list that company's live settlement records.
  Company Support History reads recorded tickets for that company through
  `GET /api/v1/platform/tenants/:id/support`. The tab stays empty until tickets exist for the
  tenant. Support Tickets reads the live queue through `GET /api/v1/platform/tickets`. Super Admin
  can create a ticket, assign it, add a note, and change status. Ticket detail uses operator codes
  such as `TKT-000001`. Migration `0022` is applied on the hosted project. Tenant workspace
  The sidebar help center (`/support`) lists, opens, replies to, and creates tickets on the same live queue through
  `GET/POST /api/v1/tenant/support`. Company admins and employees use that page to raise complaints
  or queries to Super Admin. The page shows queue counts, search, category and priority filters, status chips, and a ticket
  timeline. Settings no longer lists a separate Platform support item. Migrations `0047` and `0048` are applied on hosted project
  `dsrkpowffwtmfcwelkwa` (2026-12-25). Lead complaints are a separate tenant queue: leads raise them
  at `/raise-complaint/:slug`, and company users resolve them at `/complaints` through
  `GET/POST /api/v1/public/complaints/:slug` and `GET/PATCH /api/v1/tenant/complaints`. The tenant
  inbox shows queue counts, search, category and owner filters, assignment, replies, and a status timeline.
  The public page lets a lead raise a complaint with a required lead ID and track it with the complaint number, that lead ID, and email.
  Migration `0052` for `app.lead_complaints` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
  Company Audit History reads that company's logs through
  `GET /api/v1/platform/tenants/:id/audit`, newest first, 10 events per page, with IST timestamps
  and a 3-second refresh while the tab is open.
  `packages/database/migrations/0008_platform_tenant_support_audit.sql` is applied on the hosted
  project. Registration is stored automatically and later tenant sign-in, password change,
  sign-out, industry, and entitlement changes are appended.
  Company Entitlements lists the workspace modules and pages granted to that company. Super Admin
  can add or remove those grants for that company only. The signed-in tenant workspace reads the
  same grants and refreshes its admin pages about every half second.
  `packages/database/migrations/0006_platform_tenant_entitlements.sql` stores those grants and is
  applied to the hosted project.
  Company Usage & Limits and `/super-admin/usage` read metered storage, email, and API totals for
  each live company. Storage is the measured size of that company's platform records and any
  tenant-prefixed storage objects. Email stays at the recorded send count. API counts authenticated
  tenant workspace requests, excluding the entitlement refresh poll. Plan limits use the current
  Super Admin catalog: Starter 5 GB and 2,000 emails, Growth 25 GB and 10,000 emails, Business
  100 GB and 50,000 emails. Enterprise stays custom. API limits stay unset. The directory shows
  operator tenant ID, subscription ID, and the IST storage measurement time. A tenant dropdown
  shows only that tenant's meters and tracking events and filters the table to that company. With
  no tenant selected, the table lists every company with pagination. After migration 0017 is
  applied, usage reads return the saved snapshot. The worker enqueues one Supabase job per
  45-minute IST slot and remasures storage for every company. Redis and BullMQ are unused because
  BullMQ requires Redis and current local development does not include Redis.
  `packages/database/migrations/0007_platform_tenant_usage.sql` stores those meters and limits and
  is applied to the hosted project.
  `packages/database/migrations/0017_platform_usage_collection.sql` stores those collection jobs
  and is applied on the hosted project.
  `packages/database/migrations/0016_platform_tenant_usage_events.sql` adds an event ledger for
  storage, email, and API tracking. It is applied on the hosted project.
  Company detail no longer shows the metadata-only banner above the tabs.
  Company detail shows Overview, Organization & Owner, Subscription,
  Entitlements, Usage & Limits, Billing History, Support History, and Audit History.
  Organization & Owner shows the stored company name. Industry is optional platform metadata
  collected at tenant creation or saved from that tab.
  `packages/database/migrations/0005_platform_tenant_industry.sql` is applied on the hosted project.
  Creating a tenant from Super Admin inserts those rows
  through `POST /api/v1/platform/tenants`, creates a tenant administrator Auth account from the
  temporary password entered by Super Admin, stores a scrypt hash of that password on
  `platform.tenant_admins`, and shows the temporary password once. The tenant administrator signs
  in at the workspace with that email and password. Login reads the hash from PostgreSQL only.
  A first session with `must_change_password` must set a new password.
  Migration `0029_tenant_admin_password_login.sql` is applied on hosted project
  `dsrkpowffwtmfcwelkwa`. A development tenant administrator is seeded as `tenant@ezerx.in`.
  Tenant workspace dashboard, Leads, and Payments & Collections are wired to the API through
  `GET /api/v1/tenant/dashboard`, `/leads`, and `/payments` (Next BFF routes under
  `frontend/workspace/src/app/api/tenant`). Tenant ID, owner, and entitlements come from the
  verified administrator session; the dashboard filters (date range, owner, stage, source, lead
  value) are evaluated in PostgreSQL by `public.tenant_dashboard_summary`. Migration
  `0030_tenant_leads_payments.sql` creates `app.leads`/`app.payments` with RLS and the
  service-role RPCs (references `backend/database/065` and `066`). It was applied to hosted project
  `dsrkpowffwtmfcwelkwa` on 2026-12-21 with explicit authorization and smoke-tested through a
  rolled-back transaction (lead create/update, payment create, dashboard summary); the tables
  hold no rows yet. Cross-tenant isolation is covered by API unit tests, not yet by a database
  RLS test. ADR-017 adds a required Inbound/Outbound lead type on the add/edit lead form, separate
  from origin. Migration `0043_lead_direction.sql` stores `lead_direction` and returns it on lead
  JSON; 0043 is written and not applied. Until it is applied, the API treats a missing direction as
  Inbound. Tax invoices and E-Invoices are implemented in code against migration
  `0031_tenant_invoicing_e_invoices.sql` (references `backend/database/067` and `068`, ADR-006):
  `GET/POST /api/v1/tenant/tax-invoices` (module `sales-documents`) and
  `GET/POST /api/v1/tenant/e-invoices`, `GET .../e-invoices/eligible-tax-invoices`,
  `POST .../e-invoices/:code/cancel` (module `operations`). Each invoice is tied to a lead and gets a
  unique `INV-` number; an e-invoice is tied to one issued invoice (`EI-` number, one active per
  invoice); payment status on both is derived from `Received` payments linked through
  `payments.tax_invoice_id`. Migration 0031 was applied to the hosted project on 2026-12-21 with
  explicit authorization after a rolled-back dry run whose SQL smoke test covered invoice and
  e-invoice creation, duplicate rejection, payment linking, overpayment rejection, immutability
  guards, cancel and re-register, search, and cross-tenant isolation; the tables hold no rows. The
  database RLS isolation is exercised only by that one-off smoke test, not a repeatable test. Attachments are not
  stored (no tenant file storage) and no government e-invoice gateway is connected. Generate
  e-invoice loads every eligible issued tax invoice into a dropdown so the user can pick one
  without searching a list. Credit notes are implemented in code against migration
  `0046_tenant_credit_notes.sql` (reference `backend/database/080`, ADR-019): `GET/POST /api/v1/tenant/credit-notes`
  and `GET .../credit-notes/eligible-tax-invoices` (module `sales-documents`). Each issued credit note is
  tied to an Issued tax invoice, gets a database-assigned `CN-` number, snapshots the invoice customer,
  currency and total, and cannot exceed the remaining invoice total. Generate credit note uses a dropdown of
  those eligible invoice numbers. 0046 was applied on 2026-12-23 with authorization after a rolled-back dry run
  covering eligible invoices, numbering, remaining-credit cap, over-credit refusal, immutability, search and
  cross-tenant isolation. The credit-note list loads live rows, Generate credit note lists issued invoice
  numbers with remaining credit, and View shows the stored snapshot. Issued credit notes have no demo status
  action. The hosted table currently holds `CN-000001` against `INV-000002` for ₹100.00. Tax is not
  recalculated, issued credit notes cannot be cancelled, and invoice payment outstanding is still derived
  only from Received payments. Customer accounts, contacts, and catalog items persist through
  `GET /api/v1/tenant/customers` and the matching create/update routes (module `customers`,
  references `backend/database/081`–`084`, ADR-020). Migration `0047` plus contact lookup fix
  `0048` were applied on 2026-12-25. Migration `0049` was applied on 2026-12-29; it lists
  non-deleted leads as customer accounts and contacts, and writes Accepted quotation items into
  the catalog. Admin Users, Logs, and Signatures are implemented in code against migration
  `0050_tenant_users_signatures_admin.sql` (references `backend/database/085` and `086`, ADR-021).
  Migration `0050` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
  The company administrator can create employees with email and password, grant page access, and
  those employees can sign in. Admin Logs has Audit logs and API logs subsections. Audit logs
  read company `platform.audit_events` with search, user, module, activity, date filters, and
  pagination. Migration `0051_tenant_activity_list_filters.sql` was applied to hosted project
  `dsrkpowffwtmfcwelkwa` on 2026-12-29, so filters and pages run against the full company history.
  API logs store signed-in tenant API method, path, status, duration, actor, and time, including
  error status codes. Migration `0054_tenant_api_request_logs.sql` (reference `backend/database/093`,
  ADR-026) was applied on 2026-12-29. Signature stamps persist
  in `app.signature_stamps`. The API strips PostgreSQL base64 newlines so previews render, and
  quotations, proforma invoices, tax invoices, and delivery challans can use the uploaded stamps
  (ADR-023). Older documents that only stored the label `None` print with the current default stamp
  unless the user later saved stamp id `none`. Quotations are
  implemented in code against migration `0033_tenant_quotations.sql` (reference `backend/database/070`, ADR-008):
  `GET/POST /api/v1/tenant/quotations` and `POST .../quotations/:code/status` (module `sales-documents`),
  with a database-assigned `QT-` number, Draft/Sent/Accepted/Rejected status and derived Expired. 0033 was
  applied on 2026-12-22 with authorization after a rolled-back dry run covering numbering, lead link, expiry,
  search, paging, status rules, immutability and cross-tenant isolation; the table holds no rows. Tax is not
  calculated and items are not summed. ADR-016 requires a lead on new quotations in the API and form, keeps
  Generate quotation details disabled until a lead is selected, asks Yes/No for a proforma after save, records
  that answer in the company audit log (`POST .../quotations/:code/proforma-decision`), and requires a lead
  plus its quotation on new proforma invoices. Migration `0042_quotation_lead_proforma_flow.sql` adds the same
  create rules in the database and a dedicated decision RPC; 0042 is written and not applied. ADR-018 adds
  Save as draft, a Drafts section with edit and delete, Send as a commercial PDF plus the customer mail app,
  Accept/Deny on sent quotations, and Create order from an accepted quotation. Code adds
  `PATCH/DELETE /api/v1/tenant/quotations/:code` and list `bucket=drafts|issued`. Migration
  `0045_quotation_drafts.sql` allows draft updates and deletes; 0045 is written and not applied. Until 0045
  is applied, draft edit and delete return an explicit migration message. The platform cannot send SMTP
  email; Send downloads or shares the PDF and opens the customer mail app. Proforma invoices follow
  the same pattern against migration `0034_tenant_proforma_invoices.sql` (reference `backend/database/071`,
  ADR-009): `GET/POST /api/v1/tenant/proforma-invoices` and `POST .../proforma-invoices/:code/status`
  (module `sales-documents`), a database-assigned `PI-` number, optional lead and quotation links, immutable
  content and Draft/Issued/Cancelled status. 0034 was applied on 2026-12-22 with authorization after a
  rolled-back dry run covering numbering, lead and quotation links, lead mismatch and rejected-quotation
  refusal, search, paging, status rules, immutability and cross-tenant isolation; the table holds no rows.
  Sales Outreach is stored too (migration `0035_tenant_sales_outreach.sql`, reference
  `backend/database/072`, ADR-010): `GET/POST /api/v1/tenant/sales-outreach`,
  `PATCH .../sales-outreach/:code`, `POST .../sales-outreach/:code/status` and
  `GET/PATCH .../sales-outreach-settings` (module `sales-documents`). It has a database-assigned `OUT-`
  number, a required lead link on new saves (ADR-017; choosing the lead fills recipient fields),
  editable drafts that lock once marked Sent, and per-company letterhead
  images, defaults and attachment library. 0035 was applied on 2026-12-22 with authorization after a
  rolled-back dry run covering numbering, lead link and cross-tenant lead refusal, forward-only status,
  Sent lock, search with wildcard escaping, paging, immutability, partial settings saves and cross-tenant
  isolation; the tables hold no rows. The platform does not send email (`mailto:` opens the user's mail
  app; Sent is a manual mark). Migration `0044_outreach_requires_lead.sql` adds the same lead rule
  in the database create/update functions; 0044 is written and not applied. Historical outreach
  without a lead stay readable. E-Waybills are stored as well (migration `0036_tenant_e_waybills.sql`,
  reference `backend/database/073`, ADR-011): `GET/POST /api/v1/tenant/e-waybills`,
  `GET .../e-waybills/eligible-tax-invoices`, `PATCH .../e-waybills/:code` and
  `POST .../e-waybills/:code/cancel` (module `operations`). A registration links an Issued tax invoice and
  its lead, has a database-assigned `EW-` number, a unique 12-digit e-way bill number, one Active bill per
  invoice, editable transport details while Active, cancellation with a reason, and derived Expired status.
  0036 was applied on 2026-12-22 with authorization after a rolled-back dry run (67 checks) covering
  numbering, snapshots, duplicate invoice and number refusal, validity and field constraints, transport
  updates, immutability, cancel and re-register, search with wildcard escaping, filters, summary, paging,
  eligible invoices, grants and cross-tenant isolation; the table holds no rows. No government e-way bill
  gateway is connected, and PDF copies are not stored. Add e-way bill uses the same issued-tax-invoice
  dropdown. The Leads journey page is live too (migration
  `0037_tenant_lead_journey.sql`, ADR-012; no new tables): `GET /api/v1/tenant/leads/:code/journey` (module
  `leads`) returns one lead with a chronological timeline of its outreach, quotations, proforma invoices, tax
  invoices, payments, e-invoices and e-way bills, per-step counts and an invoiced / received / outstanding /
  overdue summary, read in one database call. Sections for modules the company does not have are left out.
  Events are derived from each record's creation time (there is no activity-history table), at most 200 rows
  per record type are returned; delivery challans were added by migration `0039_lead_journey_challans.sql` and
  orders by migration `0040_tenant_order_tracking.sql`. 0037 was applied on 2026-12-22 with authorization after a rolled-back dry run (65 checks) covering
  event order, counts, money totals, mixed currencies, derived Expired states, section exclusion, archive,
  deleted and cross-tenant leads, argument checks, grants and the row cap. Archiving a journey is still the
  existing lead update and is one-way. Delivery challans are stored too (migration
  `0038_tenant_delivery_challans.sql`, reference `backend/database/074`, ADR-013): `GET/POST /api/v1/tenant/delivery-challans`,
  `GET .../delivery-challans/eligible-tax-invoices`, `GET .../delivery-challans/prefill/:invoiceCode` and
  `POST .../delivery-challans/:code/cancel` (module `operations`). Choosing a lead or an issued tax invoice fills
  the form from the database (addresses, contact, order and delivery references, company information, signatory,
  invoice lines with dispatched and remaining quantities); challans get a database-assigned `DC-` number, can be
  partial, never exceed the invoiced quantity, are immutable and can only be cancelled with a reason. 0038 was applied
  on 2026-12-22 with authorization after a rolled-back dry run (85 checks) covering prefill, numbering, partial
  dispatch, over-dispatch refusal, cancellation freeing quantity, immutability, filters, eligible invoices, grants,
  RLS and cross-tenant isolation. PDF output is the browser print dialog. Migration `0039_lead_journey_challans.sql` (no new tables;
  replaces `public.tenant_lead_journey`) adds challans to the Leads journey as `challan` events with a `challans` count,
  gated by the `operations` module; it was applied on 2026-12-22 with authorization after a rolled-back dry run (16 checks:
  event order, refs, statuses, goods and cancel-reason facts, operations exclusion, unknown and cross-tenant leads,
  argument check, grants). End-to-end browser test on 2026-12-22 (EzeRx tenant): lead, tax invoice, e-invoice, e-way bill and
  three challans (create, partial dispatch, over-dispatch refusal, cancel and re-dispatch) all read back from the database
  and appear in the journey. Order tracking is stored too (migration `0040_tenant_order_tracking.sql`,
  references `backend/database/075`–`078`, ADR-014): `GET/POST /api/v1/tenant/order-tracking`, eligible
  invoices, prefill, workflow get/save, order update and stage update (module `operations`). One order tracks
  one Issued tax invoice; status, progress and SLA delay are derived from the stages; challans, e-way bills,
  e-invoices, payments and dispatched quantities are read live. 0040 was applied on 2026-12-23 with
  authorization after a rolled-back dry run. The dry run failed once because the order guard compared the
  generated `order_code`; that column is excluded from the comparison. After the fix the dry run passed
  workflow versioning, create-from-issued-invoice, duplicate refusal, stage rules, delay, history, query
  filters, journey gating, guards, forced RLS, grants and cross-tenant isolation, then rolled back. After
  apply the four tables were empty, RLS was forced, and anon/authenticated could not execute the RPCs.
  Browser check on 2026-12-23 (EzeRx): created OT-000001 from INV-000001 (prefill took Blue Dart
  Express and BD-TRK-556677 from the invoice), started and completed Order Confirmation (progress 17%),
  the detail view listed payment, DC-000001–003, EW-000001 and EI-000001, search returned the order
  and a non-match returned none, the lead journey showed the order, and saving the workflow stored
  version 2 while the existing order kept version 1. Bulk updates and notifications are not implemented.
  The Update stage dialog now asks only for stage and status. Saving moves the order to that stage immediately
  and returns any later stages to Pending. When the order reaches receipt and has no tax invoice, the order row
  shows a green Ready to generate tax invoice pill.
  Generate tax invoice uses the same document-picker layout as e-invoice and challan: a searchable order list
  with a normal radio, amount and dispatch status on each row, and a review panel before issue. The tax invoice
  list shows formatted dates and amounts, keeps View visible when the table scrolls, and omits disconnected
  PDF, bulk and debtor actions. Invoice details format dates and amounts for reading.
  Migration `0041_order_from_quotation.sql` (ADR-015, reference `backend/database/079`) changes new orders to
  start from an accepted quotation and generates the tax invoice after dispatch or receipt. It is written and
  not applied. Automatic generation is a Settings switch, off by default. Invoice email is not sent by the
  platform. All other
  workspace modules, plus branding/currency preferences, remain browser-local preview data. Registration filters, displayed dates, and
  monthly chart buckets use IST (`Asia/Kolkata`). Subscription amounts stay at the stored value,
  which is zero until a billed amount is recorded.   Plans & Entitlements lists the live
  `platform.plans` catalog with create/edit/delete and a tenant-wise plan review panel.
  Subscriptions lists one live commercial record per company from stored tenant plan, interval,
  amount, status, and renewal fields. Each row shows a professional subscription ID such as
  `SUB-000001`, linked to that company's tenant ID. Searching either identifier on Subscriptions
  or Companies finds the same company. Stored codes come from
  `packages/database/migrations/0013_platform_subscription_codes.sql`, which is applied on the
  hosted project.
  Billing & Invoices lists one live platform subscription invoice per company from stored tenant
  and billing details, including operator tenant ID, subscription ID, plan, amount, and status.
  A generated invoice is recorded as Paid, with paid amount equal to the invoice total. Super Admin
  can search and select a tenant to inspect only that tenant's invoice, payment, and IST date/time
  details. Super Admin can view, download, and send the generated invoice. Platform Settings is a sectioned workspace (see below); the Invoices section holds the compact
  invoice template editor for logo, header, footer, and related layout fields, and new
  invoices use that saved layout.
  `packages/database/migrations/0014_platform_subscription_invoices.sql` is applied on the hosted
  project, so the template and current invoice rows persist. Invoice email send requires
  `RESEND_API_KEY` and `INVOICE_FROM_EMAIL`.
  Payments & Refunds lists one live settlement record per platform invoice through
  `GET /api/v1/platform/payments`. A generated invoice produces a Paid settlement. The hosted
  payment check still stores `Succeeded` for Paid records until a later authorized migration.
  Stored Failed or Refunded states are kept until a later settlement overwrites them. Payment and
  refund execution are not available. Billing and Payments both include a tenant search and
  selector; choosing a tenant filters the table and shows that tenant's records only.
  `packages/database/migrations/0015_platform_subscription_payments.sql` is applied on the hosted
  project, so those settlement rows persist in `platform.subscription_payments`.
  System Health lists live checks from `GET /api/v1/platform/status`. Each row shows the service,
  endpoint, latency, IST last check, Healthy / Degraded / Down status, and the issue when a check is
  not healthy. Healthy is green, milder problems are orange, and severe failures are red. The same
  status payload feeds the header health chip.   Checks cover Super Admin and tenant APIs, PostgreSQL,
  Auth, storage, email, billing, Redis unused, and usage jobs. Invoice and payment probes do not
  rewrite stored rows. Usage probes call the usage RPC. Migrations 0016 through 0021 are
  applied on the hosted project, so usage reads return the saved snapshot, the worker can enqueue
  collection jobs, and backup jobs persist in `platform.backup_jobs`.
  Backup & Recovery lists live recovery scopes from PostgreSQL, plans, invoices, payments, usage,
  storage, and Auth. Operators can create a logical platform backup, verify its checksum, download
  the snapshot, run a restore drill, and record a blocked production restore request. Filters and
  search run against those live rows. Hosted point-in-time recovery status remains
  a warning because the current credentials do not expose it.
  Support Tickets is connected to the live platform ticket APIs. Empty queues stay empty until an
  operator or a company opens a ticket. Tenant workspace Support writes the same
  `platform.support_tickets` queue. Announcements reads live platform notices through
  `GET /api/v1/platform/announcements`. Super Admin can compose a draft, schedule a future IST
  time, publish, archive, or restore a notice for all companies, one company, or one plan. Email
  and tenant inbox delivery are not connected. Migration `0023` is applied on the hosted project.
  Administrators & Roles reads the live operator directory through
  `GET /api/v1/platform/administrators`. Super Admin can invite an operator, share a one-time
  temporary password, change role, suspend, reactivate, or revoke. Invited operators must change
  that password before the account becomes active. MFA shows verified Auth factors. Platform roles
  do not grant tenant business access.   Persistence uses migration `0024`, which is applied on the hosted project.
  Audit Logs reads live platform events through `GET /api/v1/platform/audit`. Rows use operator
  codes such as `EVT-000001`, actor, action, company, target, IST timestamp, and sanitized detail.
  Search, action filters, saved views, column visibility, pagination, and CSV export run against
  those live rows. The list is read-only. Company Audit History still reads one company's events
  through `GET /api/v1/platform/tenants/:id/audit`. Migration `0025` adds event codes, allows
  platform-scoped events, and lists the directory. If that RPC is not yet applied, the API
  assembles company events from the existing tenant audit pages.
  Platform Settings uses migration `0028` (`platform.setting_sections`), applied on the hosted project.
  Sections: Platform profile, Branding, Invoices (numbering, tax and currency display, plus the
  template), Billing policy, and Usage thresholds. Each section is validated by the API, versioned for
  conflict detection, and audited. Applied today: product name, accent color, headline, message and
  logo on the sign-in screen; invoice numbering, tax-included breakdown and currency display on
  platform invoices; sender name on invoice emails; near-limit usage alerts; and the storage collection
  interval read by the worker each cycle. Migration `0032` (applied 2026-12-22, ADR-007, reference
  `backend/database/069`) makes the rest live: the billing policy sets the trial length for new
  companies and drives an effective status (Trial, Past due, suspended) in the database; the API
  refuses writes (read-only) or all access (blocked) for lapsed companies and for companies over a
  plan limit when the limit action is Restrict; Super Admin can record a renewal or change a plan
  (daily proration is recorded, not invoiced); support contacts, legal details and the email logo
  reach invoices and the workspace; and new companies store locale, timezone and currency. Limits:
  reminders are in-app only (no emails), plan changes do not alter module entitlements, the email
  logo is sent as an inline attachment that is untested against the real provider, and no plan has an
  API limit. Changing invoice numbering rules renumbers platform invoices.
  Remaining admin directory sections still use local preview data.

## Not implemented

Production authentication, tenant verification, authorization, RLS policies, business modules,
approved business schema, subscription billing, workflow engine, financial document operations,
S3 client, queue handlers, structured production logging, production observability, deployment,
and detailed legacy parity analysis. Frontend visibility does not authenticate users or secure
routes against browser manipulation. Module grants stay Super Admin entitlements.

## Source materials

Tenant workspace search is `GET /api/v1/tenant/search`. The header Search workspace control waits
500 ms after typing, then shows ranked live matches from entitled modules plus pages and settings.
The former Global search navigation page is removed.

Tenant Analysis reports are `GET /api/v1/tenant/reports/:section` for `leads`, `sales`, `payments`,
`customers` and `geography`. The workspace Analysis pages fetch that section, render live metrics,
tables and charts, and refresh on demand or when the tab becomes visible.

The brief named seven legacy/product/database source files. None were available in the workspace
or matched Desktop search. See [SCHEMA_REVIEW.md](../database/SCHEMA_REVIEW.md) and
[FEATURE_PARITY.md](../product/FEATURE_PARITY.md) for resulting limits.

## Validation

Dependency install completed with pnpm 12.24.0; pnpm-lock.yaml was generated and passed pnpm's
supply-chain policy check. Only esbuild's build script was approved; the telemetry and optional
native-addon scripts remain denied.

- Prettier format check passed.
- Root lint passed across 13 workspace projects.
- Root TypeScript checks passed across 13 workspace projects.
- Root unit tests passed: one API health-controller test and one shared class-merging test.
- Root build passed for all three Next.js apps, the NestJS API, worker, and database package.
- Local API probe returned { status: "ok", service: "api" }. Swagger JSON was served at
  /api/docs-json and documented /health.
- Container services, database migrations/seeds, browser end-to-end tests, and source-document
  analysis were not run. Container services are outside the current workflow and reference files
  were not found.

The host initially had Node 24.18.0 and npm 11.16.0. Root scripts use Corepack with a repository
local pnpm shim because Turbo could not resolve the package-manager binary from direct Corepack
invocation on this Windows environment.

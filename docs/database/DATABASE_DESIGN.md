# Database design

## Status and source boundary

The intended model is a shared PostgreSQL database with platform and app schemas. The provided
SQL draft and detailed ER design were not present, so this document records the proposed direction
from the brief, not a verified physical schema. The first application tables are `platform.tenants` and `platform.tenant_admins`, created by
`packages/database/migrations/0002_platform_tenants.sql` for Super Admin company registration.
Hosted project `dsrkpowffwtmfcwelkwa` has migrations `0001` through `0021` applied.
`packages/database/migrations/0005_platform_tenant_industry.sql` adds optional `industry` metadata
on `platform.tenants`.
`packages/database/migrations/0006_platform_tenant_entitlements.sql` stores per-company workspace
module and page grants in `platform.tenant_entitlements`.
`packages/database/migrations/0007_platform_tenant_usage.sql` stores current IST-month usage in
`platform.tenant_usage` and plan storage and email limits on `platform.plans`.
`packages/database/migrations/0016_platform_tenant_usage_events.sql` stores per-company usage
tracking events in `platform.tenant_usage_events`. Numbered reference is
`backend/database/054_platform_tenant_usage_events.sql`. That migration is applied on the
hosted project.
`packages/database/migrations/0017_platform_usage_collection.sql` stores 45-minute IST usage
collection jobs in `platform.usage_jobs` and makes usage reads return the saved snapshot.
Numbered reference is `backend/database/055_platform_usage_jobs.sql`. That migration is
applied on the hosted project.
`packages/database/migrations/0018_platform_backup_recovery.sql` stores Super Admin backup jobs in
`platform.backup_jobs` and the retention policy in `platform.backup_policy`. Numbered references
are `backend/database/056_platform_backup_jobs.sql` and
`backend/database/057_platform_backup_policy.sql`. That migration is applied on the hosted
project.
`packages/database/migrations/0019_platform_usage_enqueue_slot.sql`,
`packages/database/migrations/0020_platform_usage_rpc_parameters.sql`, and
`packages/database/migrations/0021_platform_usage_enqueue_conflict.sql` restore the usage enqueue
RPC argument name `slot` and qualify parameter references that collided with table columns. Those
follow-up migrations are applied on the hosted project.
`packages/database/migrations/0008_platform_tenant_support_audit.sql` stores per-company support
tickets in `platform.support_tickets` and immutable, tenant-scoped audit events in
`platform.audit_events`. Numbered references are `backend/database/047_platform_support_tickets.sql`
and `backend/database/048_platform_audit_events.sql`.
`packages/database/migrations/0025_platform_audit_directory.sql` adds unique operator codes such as
`EVT-000001`, allows platform-scoped events with a null tenant, and lists the Super Admin Audit
Logs directory. Numbered reference is `backend/database/061_platform_audit_events.sql`.
`packages/database/migrations/0022_platform_support_tickets.sql` adds operator ticket codes,
category, description, assignee, closed time, and append-only history in
`platform.support_ticket_events`. Numbered reference for the event table is
`backend/database/058_platform_support_ticket_events.sql`. 0022 is applied on the hosted project.
The public RPCs list, read, create, and update tickets after Super Admin authentication. Tickets
do not store tenant business records.
`packages/database/migrations/0023_platform_announcements.sql` stores Super Admin notices in
`platform.announcements`. Numbered reference is `backend/database/059_platform_announcements.sql`.
Announcements use operator codes such as `ANN-000001`, audience all companies, one company, or one
plan, and status draft, scheduled, published, or archived. Public RPCs list, read, create, and
update announcements after Super Admin authentication. Email delivery is not part of this table.
0023 is applied on the hosted project.
`packages/database/migrations/0024_platform_administrators.sql` stores Super Admin operators in
`platform.administrators`. Numbered reference is `backend/database/060_platform_administrators.sql`.
Administrators use operator codes such as `ADM-000001`, roles Super Admin, Technical Administrator,
or Auditor, and status invited, active, suspended, or revoked. Public RPCs list, read, invite, and
update operators after platform-admin authentication. MFA is read from Auth factors. These rows do
not store passwords, tokens, or tenant business records.
`packages/database/migrations/0026_platform_administrators_ensure_fix.sql` qualifies the bootstrap
lookup so the Super Admin row can be created on first directory read.
`packages/database/migrations/0009_platform_tenant_codes.sql` adds unique `tenant_code` values
such as `0000271` on `platform.tenants`. The code keeps `27` fixed and increments the ones place,
then the digits to the left of `27`. The UUID `id` remains the primary key.
`packages/database/migrations/0010_platform_tenant_provisioning.sql` stores company setup jobs in
`platform.provisioning_jobs`.
`packages/database/migrations/0013_platform_subscription_codes.sql` adds unique
`subscription_code` values such as `SUB-000001` on `platform.tenants`. Each company keeps one
linked subscription ID next to the tenant UUID and tenant code.
`packages/database/migrations/0014_platform_subscription_invoices.sql` stores the Super Admin
invoice template in `platform.invoice_templates` and one current platform subscription invoice per
company in `platform.subscription_invoices`. These are SaaS invoices, not tenant customer tax
invoices. Numbered references are `backend/database/051_platform_invoice_templates.sql` and
`backend/database/052_platform_subscription_invoices.sql`.
`packages/database/migrations/0015_platform_subscription_payments.sql` stores one current platform
settlement row per invoice in `platform.subscription_payments`. Numbered reference is
`backend/database/053_platform_subscription_payments.sql`.
`packages/database/migrations/0028_platform_setting_sections.sql` stores Super Admin platform
configuration as one versioned JSON record per section in `platform.setting_sections` (forced RLS,
service-role functions only) and retires the unused `platform.settings` table from `0027` (reference
`062` is kept as retired). It also adds `platform_get_usage_interval()` for the usage worker.
Numbered reference is `backend/database/063_platform_setting_sections.sql`. Settings do not hold
secrets or tenant business records.
Tenant business tables are still not created.

## Schema ownership

- platform: global identities, tenants, domains, plans, subscriptions, entitlements, platform
  billing, support grants, and platform audit.
- app: tenant-owned organization, CRM, catalogue, commercial documents, payments, fulfillment,
  compliance, files, communication, marketing, reporting, and customization data.

Use UUID primary keys. Tenant-owned tables carry tenant_id where applicable. Add tenant-aware
unique constraints and composite foreign keys so a row cannot reference another tenant's parent.
Use PostgreSQL numeric with documented precision for money, explicit currency, and stable
historical snapshots.

## Commercial documents

The requested baseline is one commercial_documents model for introductions, quotations, proforma
invoices, tax invoices, and credit notes, with document items, tax rows, document links, revisions,
and payments. Separate UI modules can use the same backend model. Confirm state transitions,
immutability, tax, numbering, and payment allocation against the actual draft and legacy workflows.

## Isolation and runtime access

Use Row-Level Security on tenant-owned relations. A backend transaction sets verified tenant
context locally on the same connection that performs the work. Runtime database roles do not own
protected tables and do not have BYPASSRLS. Migrations use separate credentials. See
[MULTI_TENANCY.md](../architecture/MULTI_TENANCY.md).

## Proposed domains

Platform and subscriptions; organization and access; customization and workflows; CRM, customers,
contacts, and catalogue (`app.customer_accounts`, `app.customer_contacts`, `app.catalog_items`,
references `backend/database/081`–`083`). The customers directory also reads non-deleted
`app.leads` as accounts and contacts, and Accepted quotation items are stored in
`app.catalog_items` (migration `0049`, applied 2026-12-29); organization settings in `app.workspace_settings`
(`backend/database/084`); company employees in `platform.tenant_users` (`backend/database/085`) and
PNG signature stamps in `app.signature_stamps` (`backend/database/086`, migration `0050`);
company activity logs read `platform.audit_events` (`backend/database/061`; filtered paging is in
migration `0051`, applied 2026-12-29); company API request logs persist in
`platform.tenant_api_request_logs` (`backend/database/093`, migration `0054`, applied 2026-12-29);
appearance, brand images, lead stages, and templates in
`app.workspace_appearance`, `app.workspace_appearance_assets`, `app.lead_pipeline_stages`, and
`app.workspace_templates` (`backend/database/089`–`092`, migration `0053`, applied 2026-12-29);
commercial documents and finance; operations and compliance; files,
communications, and marketing; reporting, administration, and integrations.

Do not rely on a specific table count until the design sources are available and reviewed.

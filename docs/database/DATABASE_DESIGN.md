# Database design

## Status and source boundary

The intended model is a shared PostgreSQL database with platform and app schemas. The provided
SQL draft and detailed ER design were not present, so this document records the proposed direction
from the brief, not a verified physical schema. No business tables or production-ready migrations
have been created.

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
contacts, and catalogue; commercial documents and finance; operations and compliance; files,
communications, and marketing; reporting, administration, and integrations.

Do not rely on a specific table count until the design sources are available and reviewed.

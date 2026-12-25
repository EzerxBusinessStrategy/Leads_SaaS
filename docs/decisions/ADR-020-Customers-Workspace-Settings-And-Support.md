# ADR-020: live customer repository, workspace settings, and tenant support

- Status: Accepted. Migrations `0047` and `0048` were applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-25.
- Date: 2026-12-25

## Context

Customers (accounts, contacts, catalog), tenant organization settings, and company-raised support tickets were still browser preview data. Super Admin already had a live ticket queue, but companies could not open tickets into that queue.

## Decision

- Customer accounts, contacts, and catalog items are tenant-owned `app` tables with forced RLS and service-role RPCs. The API resolves the tenant from the verified session and requires the `customers` module.
- Organization name, business email, region, currency, and display name persist in `app.workspace_settings` and `platform.tenants.name`. Appearance, modules, workflows, and templates remain browser state.
- Tenant support uses the existing `platform.support_tickets` queue. A company can list, open, view, and reply to its own tickets. Super Admin continues to assign, note, and change status. `/support` is always granted with profile.

## Consequences

- Super Admin Support Tickets shows company-opened tickets without copying tenant business records.
- Cross-tenant ticket reads return not found.
- `0048` qualifies contact account lookup so linking a contact to an account in the same company succeeds.
- Rollback drops the new tables and tenant RPCs; existing tickets stay.

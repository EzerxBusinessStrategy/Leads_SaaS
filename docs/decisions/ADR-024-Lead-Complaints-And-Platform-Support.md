# ADR-024: platform support and tenant lead complaints

- Status: Accepted. Migration `0052` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
- Date: 2026-12-29

## Context

Company users already raise tickets to Super Admin on `platform.support_tickets`. Those tickets are not a place for a tenant's own leads to complain to the company. Leads have no workspace login, and there was no public page where they could raise a complaint.

## Decision

- Keep two separate queues. Company admins and employees open the sidebar help center at `/support` to raise complaints or queries to Super Admin. Super Admin continues to assign, note, and change status. Super Admin does not receive tenant lead-complaint records.
- Lead complaints are tenant-owned `app.lead_complaints` and `app.lead_complaint_events` rows with forced RLS. Codes are `CMP-000001` per company.
- Leads raise complaints on the public workspace page `/raise-complaint/:slug`. The API resolves the company from the slug, never from a client-supplied tenant ID. A lead ID is required. The complaint is stored only when that ID matches a non-deleted lead in the company. If the lead record has an email, the submitted email must match it.
- After submit, a lead can check status or reply with the complaint number, the same lead ID, and the same email. Tracking is refused when the lead ID is missing.
- Signed-in company admins and employees use `/complaints` to search and filter the queue by status, category, and owner, read the timeline, reply, assign, and change status. `/complaints` is always granted with profile, like `/support`.
- Public status and replies return only public events. Internal notes stay on the tenant inbox.

## Consequences

- Cross-tenant complaint reads return not found.
- Hosted project `dsrkpowffwtmfcwelkwa` applied `0052` on 2026-12-29. The live inbox and public form persist complaints.
- Rollback drops the new tables and RPCs and deletes stored lead complaints. Platform support tickets stay.

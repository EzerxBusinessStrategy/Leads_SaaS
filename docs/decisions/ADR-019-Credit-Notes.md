# ADR-019: Issued credit notes against stored tax invoices

- Status: Accepted. Migration `0046` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-23 with explicit user authorization, after a rolled-back dry run with an end-to-end SQL smoke test.
- Date: 2026-12-23

## Context

ADR-006 stored issued tax invoices and named credit notes as the correction path. The workspace credit-note screen remained a browser-memory preview: the user typed an invoice search, saved a demo draft, and the row disappeared on refresh.

## Decision

- **Credit notes are stored** in `app.credit_notes`. A credit note names one Issued tax invoice through a tenant-aware foreign key and snapshots the invoice number, customer, currency, lead and invoice total.
- **The database issues the number** (`CN-000001`) under an advisory lock. Clients cannot supply the number, tenant, customer, currency or invoice total.
- **Issued credit notes are immutable.** There is no cancel in this slice. Corrections of a credit note wait for a later decision.
- **Remaining credit is exact.** The credit amount must be greater than zero. The sum of Issued credit notes for one invoice cannot exceed that invoice total. The invoice row is locked while this is checked.
- **Generate credit note uses a dropdown** of issued tax invoices that still have remaining credit, including the invoice number, customer and remaining amount.
- **Payment status stays derived from Received payments.** Credit notes do not yet reduce invoice outstanding. That change is a later finance slice.

## Consequences

- The credit-note list, generate form and View panel read and write live rows scoped by the verified session tenant. Issued credit notes stay immutable, so View has no status-change action.
- Sales reports and global search still omit credit notes until those sources are updated.
- Rollback drops the new table and functions, which deletes credit note rows.

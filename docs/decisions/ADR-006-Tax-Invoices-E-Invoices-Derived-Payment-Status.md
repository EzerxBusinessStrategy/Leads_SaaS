# ADR-006: lead-linked tax invoices, e-invoice registrations, and derived payment status

- Status: Accepted. Migration `0031` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-21 with explicit user authorization, after a rolled-back dry run with an end-to-end SQL smoke test.
- Date: 2026-12-21

## Context

The E-Invoice area was a browser-memory preview. A user could save an e-invoice for any typed invoice number, with no link to a lead, no unique invoice identity, and no way to know whether the invoice had been paid. Tax invoices were also preview-only, so an e-invoice could not refer to a stored document.

## Decision

- **Tax invoices are stored** in `app.tax_invoices`. Each invoice belongs to exactly one lead through a tenant-aware foreign key, and the database issues a per-tenant unique number (`INV-000001`) under an advisory lock. Clients cannot supply the number, the tenant, or the total. Issued invoices are immutable (a trigger rejects edits and deletes); corrections will be credit notes.
- **E-invoice registrations are stored** in `app.e_invoices`. A registration names one issued tax invoice and snapshots its number, customer, total, and currency. A partial unique index allows one active registration per invoice, so a duplicate attempt fails with HTTP 409. Cancelling keeps the row and records the reason. IRN and acknowledgement fields are optional because no government gateway is connected.
- **Payment status is derived, not stored.** `app.payments` gains an optional `tax_invoice_id`. An invoice is Paid, Partially paid, or Unpaid from the sum of its `Received` payments, and Overdue when unpaid past its due date. The e-invoice list and the eligibility list read this at query time, so an invoice and its payments cannot disagree. A payment cannot be linked to a cancelled invoice, and a `Received` payment cannot push an invoice past its total (the invoice row is locked while this is checked).
- **Search is server-side.** `GET /api/v1/tenant/e-invoices` accepts a multi-term search over e-invoice ID, tax invoice ID, lead ID, customer, lead contact, IRN, and acknowledgement number, plus status, payment, owner, and date filters. It returns the page, a summary that follows the filters, and the owner options. Wildcards in user text are escaped. Trigram indexes (`pg_trgm`) back the ID and customer columns.
- **No attachments.** The backend has no tenant file storage, so e-invoice and tracking attachments are not persisted and the UI says so.

## Consequences

- The e-invoice and tax invoice screens read real rows scoped by the verified session tenant, with RLS on the new tables.
- E-Waybill, delivery challans and order tracking read stored tax invoices. Credit notes are stored separately in ADR-019 (migration 0046, applied 2026-12-23).
- The summary reports one currency or "Mixed currencies"; it does not convert between currencies.
- Search filters tenant rows with `ILIKE`. Trigram indexes help ID lookups; very large tenants may need measured tuning (see the performance skill) before relying on it.
- Rollback drops the new tables and functions and restores the 0030 payment functions, which deletes invoice and e-invoice rows.

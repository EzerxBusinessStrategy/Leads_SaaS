# ADR-009: Stored proforma invoices linked to quotations

Status: accepted (2026-12-22)

## Context

The Proforma invoices list and the Generate proforma invoice form were browser-only demo data. A proforma
invoice is normally prepared from a lead or an accepted quotation and is a source for the tax invoice form,
so it must be stored per tenant, searchable on the server and safe to reference later.

## Decision

- Store proforma invoices in `app.proforma_invoices` (migration `0034`, reference `backend/database/071`)
  behind service-role `public.tenant_proforma*` RPCs, using the same pattern as quotations (ADR-008): tenant
  context set inside each RPC, forced RLS, per-tenant numbering under an advisory lock, trigram search.
- The proforma number (`PI-000001`) is assigned by the database when the document is saved. The form no
  longer accepts a typed number.
- A proforma invoice may link to a lead and/or a quotation through tenant-aware foreign keys. A quotation
  link without a lead inherits the quotation's lead; a lead that differs from the quotation's lead and a
  rejected quotation are refused.
- ADR-016 requires both a lead and its quotation on every new proforma invoice.
- Content is immutable once saved: the guard trigger allows only `status` and `updated_at` to change and
  forbids deletes. A correction is a new proforma invoice, and a mistaken one is cancelled.
- Status flow is Draft -> Issued -> Cancelled, or Draft -> Cancelled; Cancelled is final. There is no
  derived expiry because a proforma invoice has no validity date.
- API: `GET/POST /api/v1/tenant/proforma-invoices`, `POST .../proforma-invoices/:code/status` (module
  `sales-documents`; writes use the subscription and usage write gate from ADR-007). The browser calls them
  only through the Next BFF routes under `/api/tenant/proforma-invoices`.
- Amounts are entered, validated as exact decimals and stored as `numeric(14,2)`. The shared amount rules
  with quotations live in one input reader. Tax is not calculated and items are not summed.

## Consequences

- No edit or delete UI for saved proforma invoices; no PDF, email send, payment collection or approval.
- A proforma invoice is not a tax invoice: it has no tax invoice number and is not linked to payments. The
  tax invoice form can still load a stored proforma invoice as a source, but the tax invoice API does not yet
  record the proforma link.
- The workspace preloads at most the 200 most recent proforma invoices for the tax invoice source picker and
  record details; the Proforma invoices list itself pages on the server.
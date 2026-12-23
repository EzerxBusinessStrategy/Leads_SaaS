# ADR-008: Stored quotations with immutable content and derived expiry

Status: accepted (2026-12-22)

## Context

The Quotations list and the Generate quotation form were browser-only demo data. Quotations feed the lead
journey, the proforma invoice "Fetch from quotation" picker and tax invoice sources, so they need to be
stored per tenant, searchable on the server and safe to reference later.

## Decision

- Store quotations in `app.quotations` (migration `0033`, reference `backend/database/070`) behind
  service-role `public.tenant_quotation_*` RPCs, mirroring the tax invoice pattern: tenant context set
  inside each RPC, forced RLS, per-tenant numbering under an advisory lock, trigram search indexes.
- The quotation number (`QT-000001`) is assigned by the database when the quotation is saved. The form no
  longer accepts a typed number. Tenant-configurable numbering is not implemented.
- Content is immutable once saved: the guard trigger allows only `status` and `updated_at` to change and
  forbids deletes. A correction is a new quotation.
- Status flow is Draft -> Sent -> Accepted or Rejected. `Expired` is derived from `expiry_date` in the
  tenant timezone at read time and is never stored; an expired Draft or Sent quotation cannot be advanced.
- API: `GET/POST /api/v1/tenant/quotations`, `POST .../quotations/:code/status` (module `sales-documents`;
  writes use the subscription and usage write gate from ADR-007). The browser calls them only through the
  Next BFF routes under `/api/tenant/quotations`.
- Amounts are entered, validated as exact decimals and stored as `numeric(14,2)`. Tax is not calculated and
  line items are not summed.
- ADR-016 requires a lead on every new quotation.

## Consequences

- ADR-018 replaces the draft immutability, PDF, and accept/deny rules. Issued quotations stay
  immutable except for status.
- The workspace preloads at most the 200 most recent quotations for the lead journey and proforma picker;
  the Quotations list itself pages on the server.
- Proforma invoices remain preview-only and read stored quotations.
# ADR-011: Stored e-way bill registrations linked to issued tax invoices

Status: accepted (2026-12-22)

## Context

E-Waybills was a browser-only form: records lived in memory, the number was typed by the user, PDF copies were
held in the browser session and the list reset on refresh. A company needs e-way bills saved to the database,
visible after a refresh, tied to the tax invoice and lead they belong to, and searchable by number, invoice,
customer and vehicle.

## Decision

- Store registrations in `app.e_waybills` (migration `0036`, reference `backend/database/073`) behind
  service-role `public.tenant_e_waybill*` RPCs, using the e-invoice and quotation pattern: tenant context set
  inside each RPC, forced RLS, per-tenant numbering under an advisory lock, trigram search.
- No government (NIC / GST portal) e-way bill gateway is connected. A registration records an e-way bill the
  company generated on the GST portal: its 12-digit number, date, validity and transport details. The platform
  does not generate, validate or cancel the bill on the portal.
- Each registration gets a database-assigned `EW-000001` number. The client names only the tax invoice; the
  lead, customer, total and currency are resolved and snapshotted in the database.
- Only an Issued tax invoice can have an e-way bill. An invoice can have one Active bill at a time, and an
  e-way bill number can be registered once per company. Cancelling a bill (with a reason) frees the invoice for
  a new bill with a new number; the cancelled number stays taken.
- While Active, only transport details (mode, vehicle, transporter name and GSTIN, valid-until date, notes)
  can change, mirroring Part B updates. Everything else is immutable, a Cancelled bill never changes, and rows
  are never deleted.
- "Expired" is derived: an Active bill whose valid-until date is before the viewer's local date (timezone sent
  by the browser, validated by the database). Summary counts, status filters and paging run on the server.
- API: `GET/POST /api/v1/tenant/e-waybills`, `GET .../e-waybills/eligible-tax-invoices`,
  `PATCH .../e-waybills/:code` and `POST .../e-waybills/:code/cancel` (module `operations`; writes use the
  subscription and usage write gate from ADR-007). The browser calls them only through the Next BFF routes
  under `/api/tenant/`.

## Consequences

- PDF or image copies of the bill are not stored because there is no private tenant file storage. The old
  "Uploaded copies" demo section and CSV export were removed rather than left as session-only features.
- The portal's own validity rules (distance-based validity, extensions, consolidated bills, vehicle-change
  history) are not modelled; the valid-until date is entered by the user.
- "Missing vehicle" in the summary counts only Active, unexpired Road bills without a vehicle number.
- Order tracking no longer sees e-way bills as preloaded demo records.
- Saved bills are owned by the company administrator account that saved them; there is no per-user permission.
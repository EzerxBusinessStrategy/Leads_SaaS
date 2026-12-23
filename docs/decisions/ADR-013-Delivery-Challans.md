# ADR-013: Stored delivery challans prefilled from issued tax invoices

Status: accepted (2026-12-22)

## Context

The delivery challan page was a browser-only form: the challan number was typed by the user, records lived in
memory and disappeared on refresh, and the form copied fields from whichever tax invoice record the browser
happened to hold. A company needs challans saved to the database, tied to the tax invoice and lead they were
raised for, with the form filled from that invoice, and it must be possible to dispatch an invoice in parts.

## Decision

- Store challans in `app.delivery_challans` (migration `0038`, reference `backend/database/074`) behind
  service-role `public.tenant_delivery_challan*` RPCs, using the e-way bill and e-invoice pattern: tenant
  context set inside each RPC, forced RLS, per-tenant numbering under an advisory lock, trigram search.
- The client names only the tax invoice. The lead, customer name, invoice date, total and currency are resolved
  in the database; the invoice code and customer name are snapshotted on the challan.
- Each challan gets a database-assigned `DC-000001` number. The typed challan-number field was removed.
- Only an Issued tax invoice can have a challan. Several challans per invoice are allowed (partial dispatch).
- Prefill is server-side: `tenant_delivery_challan_prefill` reads the invoice's stored detail sections
  (billing and shipping address, contact, buyer's order number and date, dispatched-through, destination,
  tracking, device serial, warranty, company information, signatory), falls back to the lead's address,
  name and phone, and parses the "Item N: ..." fields into invoice lines. The quantity of a line is the leading
  number of its quantity text (for example "4 Nos"); text that is not clearly a number ("As agreed", "1,000
  pcs") is treated as unmeasurable rather than guessed.
- A challan item may carry the invoice line it dispatches. Across non-cancelled challans, the quantity
  dispatched for a line can never exceed the invoiced quantity; the check runs under a row lock on the invoice
  so concurrent challans are serialized. Items without a line, and lines whose quantity is unmeasurable, are not
  limited. Prefill and the eligible-invoice list report dispatched, remaining and "fully dispatched".
- A challan is immutable once saved. It can only be cancelled with a reason; cancelling frees its quantities
  and its number is never reused. Cancelled rows never change and rows are never deleted (guard trigger).
  "Created" means the document was prepared; it is not proof of shipment or delivery.
- API: `GET/POST /api/v1/tenant/delivery-challans`, `GET .../delivery-challans/eligible-tax-invoices`,
  `GET .../delivery-challans/prefill/:invoiceCode` and `POST .../delivery-challans/:code/cancel` (module
  `operations`; writes use the subscription and usage write gate from ADR-007). The browser calls them only
  through the Next BFF routes under `/api/tenant/`.
- The page lets the user pick a lead (from the loaded leads) and/or search issued invoices; a lead with a single
  dispatchable invoice selects it automatically. Everything else is filled from the prefill and stays editable.
  The list is server-side (search, status, financial year or date range, paging) with cancel-with-reason.

## Consequences

- PDF output is still the browser print dialog; no file is stored because there is no private tenant file
  storage. Signature stamps live in the browser, so only the stamp id is saved and a stamp image appears on a
  reprint only in a browser that has it.
- Sender data comes from the invoice's own Company information section; the business type is not on the
  invoice and is entered by hand.
- Challans are no longer demo records in the workspace's browser-local list. Order tracking reads a challan
  live from the database for the order's tax invoice (ADR-014). The Leads journey lists challans as of
  migration 0039 (ADR-012).
- Invoice lines are read from stored text, so remaining quantities are only as reliable as that text.
- Saved challans are owned by the company administrator account that saved them; there is no per-user permission.
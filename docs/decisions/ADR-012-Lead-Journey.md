# ADR-012: Lead journey read from stored records

Status: accepted (2026-12-22)

## Context

The Leads journey page was built from browser-only records: it listed a lead and the demo documents linked to
it, reset on refresh, and could not show payments, e-invoices or e-way bills. A company admin needs to pick a
lead and see everything that happened to it, in order, from live data.

## Decision

- One read-only RPC, `public.tenant_lead_journey` (migration `0037`), gathers the lead, a chronological event
  list, per-step counts and a money summary in a single call. It creates no tables and changes no data, so no
  numbered table reference is added. It is SECURITY DEFINER, granted to `service_role` only, and sets the
  tenant context transaction-locally like the other tenant RPCs.
- API: `GET /api/v1/tenant/leads/:code/journey`, gated by the `leads` module. The tenant comes from the verified
  administrator session. Sections are included only when the company also has the matching module: sales
  documents (outreach, quotations, proformas, tax invoices), operations (e-invoices, e-way bills) and finance
  (payments). The response reports which were included so the page can say "not in your plan" instead of
  implying nothing happened.
- Events are derived from each record's own creation time. There is no activity-history table, so edits and
  status changes are not events; the status shown is the current one. Quotation and e-way bill "Expired" are
  derived using the company timezone, as on their list pages.
- Money covers the lead's Issued tax invoices only. Received is capped at each invoice total, overdue uses the
  invoice due date, and the currency is null (shown as "Mixed currencies") when invoices differ in currency.
- At most 200 rows per record type are returned; counts always cover every row and `truncated` says when a type
  was cut short.
- The page takes its lead list from the already-loaded leads, offers Active and Archived views and a search,
  and reuses the existing lead update to archive a journey once a tax invoice has been issued.

## Consequences

- Delivery challans joined the journey in migration 0039 (they are gated by the `operations` module like e-invoices and e-way bills, show their Created/Cancelled status, goods summary, dispatch details and cancel reason, and reference their tax invoice). Orders joined the journey in migration 0040 (ADR-014): `order` events gated by the `operations` module, with progress and current stage, referencing the tax invoice and carrying no amount.
- Payments appear only if recorded against the lead or one of its invoices.
- A lead with a very large history shows its newest 200 records per type; the counts above the timeline stay
  complete.
- The rule that a journey can be archived once a tax invoice is issued is unchanged and archiving is one-way.

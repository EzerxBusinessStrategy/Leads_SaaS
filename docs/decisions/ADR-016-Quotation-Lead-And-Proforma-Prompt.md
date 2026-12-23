# ADR-016: Quotations require a lead; proforma is an optional Yes/No step

Status: accepted (2026-12-23)

## Context

A quotation could be saved without a lead, and a proforma invoice could stand alone. The sales flow
now starts with a lead, then a quotation, then an optional proforma.

## Decision

- A new quotation must name an existing lead. The API, form and database create function refuse a
  missing or unknown lead. Historical quotations without a lead stay readable.
- After a quotation is saved, the quotations page asks whether to create a proforma invoice. The
  same question is available from a small button on that page.
- Yes and No are written to the company audit log (`platform.audit_events`) as `Yes` or `No`, with
  the quotation code as the target. The API records the answer through the existing company audit
  RPC, and through `tenant_quotation_proforma_decision` after migration `0042` is applied. The
  platform records the answer; it does not create the proforma automatically.
- Yes opens the proforma form with that quotation and its lead already selected. A new proforma
  invoice must name both a lead and a quotation that belongs to that lead.
- The API and workspace already require a lead on quotation create and a lead plus quotation on
  proforma create. Migration `0042` adds the same rules in the database create functions. It is not
  applied until authorized.

## Consequences

- Existing quotations or proforma invoices without the new links remain stored. Database create
  functions keep the previous optional-link behavior until `0042` is applied. The API still refuses
  new creates that omit the required links.
- Super Admin Company Audit History shows the Yes/No events for that tenant.

# ADR-023: signature stamp previews and document usage

- Status: Accepted
- Date: 2026-12-29

## Context

Admin Signatures stored PNG stamps, but previews were easy to miss, the upload form was cramped, and quotation PDFs printed only the signatory name. PostgreSQL `encode(..., 'base64')` inserts newlines, which browsers reject in `data:` image URLs.

## Decision

- The API strips whitespace from stored PNG previews before returning them. Uploads also accept base64 that contains line breaks.
- Admin Signatures uses a drop zone, a local preview, and cards with labeled Set as default and Delete actions.
- Quotations and proforma invoices store the chosen stamp id and label. Send builds the quotation PDF with that stamp image.
- Tax invoices copy quotation details, including the stamp. Delivery challans keep their own stamp picker and print the selected image. An empty stored challan stamp uses the current default; choosing No signature stores `none`.
- Record details for quotations, proforma invoices, and tax invoices can print with the resolved stamp.

## Consequences

- Existing stamps remain usable after refresh; preview images render even when the stored payload contains newlines.
- A deleted stamp no longer prints, while the saved stamp name stays on the document snapshot.
- Choosing No signature stores stamp id `none`. Older documents that only stored the label `None` use the current default uploaded stamp when they print.

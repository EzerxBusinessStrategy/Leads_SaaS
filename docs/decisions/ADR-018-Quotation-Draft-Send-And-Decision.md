# ADR-018: Quotation drafts, customer PDF send, and accept or deny

Status: accepted (2026-12-23)

## Context

ADR-008 stored quotations as immutable after save, with no PDF and no email. The workspace now
needs a sales workflow: save a draft, send a commercial quotation PDF to the customer, then let
the tenant administrator mark the sent quotation accepted or denied. An accepted quotation is
the source for order tracking (ADR-015).

## Decision

- Save creates or updates a Draft. Drafts appear in the Quotations Drafts section. A draft can
  be edited or deleted while it stays a Draft and is not linked to a proforma invoice or order.
- Send requires a customer email. The workspace builds an A4 commercial quotation PDF from the
  saved snapshot, downloads or shares that file, and opens the customer mail app. The platform
  does not send SMTP email, matching outreach and invoice delivery.
- After Send, quotation content is immutable. Status still moves Draft -> Sent -> Accepted or
  Rejected. The workspace shows Rejected as Denied. Expired remains derived.
- A Sent quotation can be accepted or denied from the Quotations list or the record detail.
  An Accepted quotation shows Create order, which opens order tracking with that quotation
  selected. Order create still requires an accepted quotation, a lead, and the existing amount
  rules.
- API: `PATCH/DELETE /api/v1/tenant/quotations/:code` edit or delete a draft. List accepts
  `bucket=drafts|issued`. Migration `0045_quotation_drafts.sql` allows draft updates and
  deletes and adds the bucket filter. Issued content stays immutable. `0045` is not applied
  until authorized. Until then, create, send, accept, and deny still use the applied `0033`
  routes; draft edit and delete return an explicit migration message.

## Consequences

- ADR-008 immutability now applies after Send. Drafts remain mutable.
- Customer delivery depends on the user's mail app and the downloaded PDF. Server-side email
  and a stored issued PDF snapshot are not implemented.
- Database enforcement of draft edit and delete waits for `0045`.

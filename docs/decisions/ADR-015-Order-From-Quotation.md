# ADR-015: Orders from accepted quotations, invoices after fulfillment

Status: accepted (2026-12-23)

## Context

ADR-014 created one order per issued tax invoice. The requested sales flow is lead, quotation, customer
confirmation, sales order, dispatch or receipt, then invoice.

## Decision

- A new order is created from an Accepted quotation that has a lead and amounts. The order stores the quotation
  id and code. One order per quotation.
- Existing orders keep their invoice link. New orders start without an invoice.
- An invoice can be generated only after the order is recorded as dispatched or received. Dispatched means a
  completed delivery, handover, dispatch or ship stage, or a created challan on an existing invoice. Received
  means a completed customer-acceptance or receipt stage. These are recorded stage times, not independent proof
  of delivery.
- Settings → Workflows has an automatic invoice switch, off by default. When it is on, completing the receipt
  stage generates the invoice from the quotation snapshot.
- When automatic generation is off, the invoice screen asks for an eligible order and reads the quotation data.
- The platform cannot send email. The invoice is stored as Not sent. A person opens the customer mail app and
  marks the invoice sent.

## Consequences

- Delivery challans, e-way bills and e-invoices still require an issued tax invoice, so those documents are
  created after the invoice exists.
- Migration `0041` was applied on 2026-12-23 after authorization. Existing order OT-000001 kept invoice INV-000001.

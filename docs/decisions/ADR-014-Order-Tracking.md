# ADR-014: Order tracking stored against issued tax invoices

Status: accepted (2026-12-23)

## Context

Order tracking was browser demo state. Orders, stages and workflow settings disappeared on refresh, filters ran
in the browser, and linked challans, e-way bills and payments were whatever the browser had loaded. A company
needs one order per issued tax invoice, a workflow it can configure, stage progress with SLA delay, and links
to the billing and dispatch records that already exist in the database.

## Decision

- Store the workflow, orders, stages and history in `app.order_tracking_workflows`, `app.order_trackings`,
  `app.order_tracking_stages` and `app.order_tracking_activities` (migration `0040`, references
  `backend/database/075`–`078`) behind service-role `public.tenant_order_tracking*` RPCs. Tenant context is set
  inside each RPC. RLS is forced. Runtime roles cannot read the tables directly.
- One order tracks one Issued tax invoice. The client names only the invoice. The lead, customer, goods,
  addresses, value and currency are read and snapshotted in the database. The order number `OT-000001` is
  assigned per tenant under an advisory lock.
- Each company has one workflow (up to 20 stages, at least one active required stage). Until an administrator
  saves one, a six-stage default applies (version 1). The first real save stores version 2; an unchanged save
  does not bump the version. An order copies the enabled stages when it is created, so later workflow edits do
  not change existing orders. An optional stage can be left out of a new order; a required stage cannot.
- Stage status is Pending, In Progress, Completed or Skipped. Only a Pending optional stage can be skipped.
  A stage can start or complete only after every earlier stage is Completed or Skipped. Start and completion
  times are required for the matching status, cannot be more than five minutes in the future, and completion
  cannot precede the start. Moving a stage back after later stages have progressed requires confirmation.
  Pending clears the times. No status is treated as proof of shipment or delivery; the times and details are
  what a person recorded.
- Order status, progress, current stage and delay are derived from the stages. An order is delayed when an
  In Progress stage has passed its expected hours. Expected completion shown in the browser is a projection
  from those hours, not a stored promise.
- Orders, stages and history are never deleted. History is append-only. The invoice link and snapshots cannot
  change. The generated `order_code` is excluded from the guard comparison because a BEFORE trigger sees it
  unset.
- Delivery provider and tracking reference are prefilled from the invoice, then the newest active challan,
  then the newest active e-way bill. Recording them on a stage keeps the order fields in step. Payment status,
  dispatched quantities, challans, e-way bills and e-invoices are read live for the order's invoice.
- Assignee is free text. The real database has a company administrator identity, not a staff directory.
- API, module `operations` (writes use the subscription write gate): list, eligible invoices, prefill, create,
  get, update, stage update, workflow get and save. The browser calls them only through `/api/tenant/`.
- The lead journey returns orders as `order` events with an `orders` count, gated by `operations`. Orders
  carry no amount in the journey so the invoice value is not counted twice.

## Consequences

- Bulk stage updates and per-user assignment from the old demo page are not implemented. CSV export reads
  every matching page from the API (capped) and quotes cells, including a leading formula character.
- Notifications are not sent when a stage becomes due.
- The workflow editor lives in Settings → Workflows and saves through the API. Company admins without the
  Operations module cannot change it.
- Stage detail fields are chosen from the stage name (dispatch, ship, courier, delivery or handover record
  the delivery provider and tracking reference; other stages record who handled the stage and a reference).

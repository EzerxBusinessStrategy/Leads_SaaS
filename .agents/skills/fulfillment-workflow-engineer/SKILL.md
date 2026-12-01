---
name: fulfillment-workflow-engineer
description: Design or implement CRMS order fulfillment, delivery challans, shipment tracking, warranty coverage, and operational status workflows.
---

# Fulfillment workflow engineer

## Scope and references

Use for order confirmation, stock/service handoff, delivery challans, shipments, tracking, delivery, warranty, or claims. Read [feature parity](../../../docs/product/FEATURE_PARITY.md), [module catalog](../../../docs/product/MODULE_CATALOG.md), and approved process evidence.

## Work

- Define state owners, prerequisites, permitted transitions, partial fulfillment, cancellation, exception handling, and customer-facing status visibility.
- Keep the workflow tenant-configurable only for validated stages and notifications; enforce required approvals, authorization, and document links in the API.
- Coordinate invoice and payment dependencies with the commercial-document owner; use idempotent jobs for notifications and external carrier updates.

## Guardrails

Do not let a status label imply shipment or delivery proof without recorded evidence. Preserve operational and issued-document history; do not assume the unavailable legacy flow's state machine.

## Verification and acceptance

Tests prove legal transitions, repeated and out-of-order events, partial delivery, cancellation, tenant isolation, and retry safety. Browser flow exposes current status and next permitted action without showing another tenant's shipment.

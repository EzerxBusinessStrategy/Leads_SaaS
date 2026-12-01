---
name: commercial-document-engineer
description: Design or implement CRMS introductions, quotations, proforma invoices, tax invoices, credit notes, revisions, and document relationships.
---

# Commercial document engineer

## Scope and references

Use for commercial document lifecycle, numbering, approval, revisions, line items, tax snapshots, payment links, or conversion flows. Read [commercial document architecture](../../../ARCHITECTURE.md), [feature parity](../../../docs/product/FEATURE_PARITY.md), [database design](../../../docs/database/DATABASE_DESIGN.md), and approved source workflows.

## Work

- Specify document types, state transitions, authority, numbering scope, draft/edit/issue rules, correction path, and relationships before implementation.
- Preserve a stable issued snapshot of party details, items, amounts, currency, tax, terms, and rendered version; model revisions and credit notes as auditable actions.
- Coordinate calculation rules with finance-tax-engineer and rendering rules with document-template-engineer.

## Guardrails

Do not mutate issued content in place, reuse a number unsafely, or infer tax/legal state transitions from the proposal alone. Keep platform subscription invoices separate from tenant customer documents.

## Verification and acceptance

Tests cover allowed and denied transitions, concurrent numbering, retries, revision immutability, totals, and permission scope. A generated issued document can be reproduced from its stored snapshot and has an auditable correction path.

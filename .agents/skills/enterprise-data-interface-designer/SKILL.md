---
name: enterprise-data-interface-designer
description: Design or improve high-density CRMS tables, search, filters, record details, and business forms used for daily commercial operations.
---

# Enterprise data interface designer

## Scope and references

Use for record lists, dashboards, CRM detail views, finance forms, filters, or bulk operations. Read [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md), [feature parity](../../../docs/product/FEATURE_PARITY.md), and the owning feature requirements and contracts.

## Work

- Identify the user's recurring decision and the fields needed to make it. Set column order, alignment, sorting, grouping, row actions, status treatment, and responsive priority from that task.
- Design search, filters, pagination, selection, bulk actions, form validation, and clear empty/loading/error states as one complete interaction model.
- Preserve information hierarchy and contextual actions without relying on color alone; keep financial amounts, dates, identifiers, and units consistently formatted.

## Guardrails

Do not add ornamental cards around every data group, hide important values behind hover-only actions, or imply that filtering grants access. Do not fabricate metrics or records in production views.

## Verification and acceptance

Use representative dense data and edge states in a running browser. Inspect desktop and mobile screenshots, keyboard operation, truncation, overflow, filter persistence, and action availability. Verify every displayed value maps to an authorized API field.

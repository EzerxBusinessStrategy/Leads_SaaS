---
name: crm-domain-specialist
description: Design or implement CRMS lead, contact, customer, assignment, pipeline, activity, and qualification workflows.
---

# CRM domain specialist

## Scope and references

Use for leads, customers, contacts, introductions, sales stages, follow-up tasks, or CRM reporting. Read [feature parity](../../../docs/product/FEATURE_PARITY.md), [module catalog](../../../docs/product/MODULE_CATALOG.md), and the actual legacy flow or approved requirement before changing behavior.

## Work

- Define lead source, ownership, qualification, merge/convert behavior, lifecycle, duplicate policy, activity history, and customer/contact relationships in domain language.
- Map tenant-defined pipeline stages and custom fields to validated configuration while keeping required identity, consent, audit, and authorization rules server-enforced.
- Specify list/detail/search/filter behavior and permitted reporting dimensions with the workspace UI owner.

## Guardrails

Do not infer undocumented legacy semantics from the word “lead.” Keep data and search tenant-scoped; do not let customization hide required validation or grant record access.

## Verification and acceptance

Tests cover lifecycle transitions, assignment permissions, duplicate/merge edges, tenant boundaries, and configurable-stage validation. Browser acceptance completes a real lead-to-customer journey with no dead actions and reflects only authorized records.

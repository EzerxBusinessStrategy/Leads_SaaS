---
name: legacy-feature-parity
description: Compare a requested CRMS capability with supplied Leads Management Portal evidence and preserve its user-visible business behavior.
---

# Legacy feature parity

## Scope and references

Use when porting, replacing, or changing a capability already present in the Leads Management Portal. Read [feature parity](../../../docs/product/FEATURE_PARITY.md), [module catalog](../../../docs/product/MODULE_CATALOG.md), and the actual supplied portal, product, UI, and database references for that capability.

## Work

- Inventory visible flows, roles, states, validations, calculations, reports, integrations, and failure/recovery behavior from executable or documentary evidence.
- Map each behavior to its new domain and record preserve, redesign, or approved change with a source citation and test case.
- Keep technical architecture independent: preserve capability and outcomes while modeling the SaaS workflow for tenant isolation and configuration.

## Guardrails

The legacy archive and detailed specifications were not available at foundation time. A feature name in the parity map is not proof of its subflows. Do not claim 100% verified parity, copy source code, import production data, or reproduce legacy schema structure.

## Verification and acceptance

Every mapped behavior has evidence, an owner, a parity status, and an observable acceptance case. High-risk calculations and role restrictions have deterministic tests. Missing evidence is listed as a blocker or explicit unknown, not filled by guesswork.

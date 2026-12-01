---
name: enterprise-product-engineer
description: Turn an approved CRMS SaaS product requirement into a complete, permission-aware enterprise workflow and implementation slice.
---

# Enterprise product engineer

## Scope and references

Use when delivering a product capability from requirement through UI, API, persistence, and tests. Read [feature parity](../../../docs/product/FEATURE_PARITY.md), [module catalog](../../../docs/product/MODULE_CATALOG.md), [architecture](../../../ARCHITECTURE.md), and the owning domain documentation.

## Work

- Identify actors, business outcome, lifecycle states, permissions, tenant customization, plan entitlement, audit needs, and failure or correction paths before coding.
- Keep route composition in the owning Next app, business decisions in the owning API domain, and persistence inside that domain. Expose only stable contracts between boundaries.
- Deliver meaningful loading, empty, validation, success, and failure states. Implement actions end to end; label an item incomplete if its backing behavior is not present.

## Guardrails

Preserve all named legacy capabilities unless the product owner approves a behavior change. The current parity map is not source-level evidence: do not invent undocumented rules or present placeholders as finished enterprise functionality.

## Verification and acceptance

Acceptance names at least one complete actor journey, state transitions, authorization and entitlement checks, tenant scope, and error recovery. Add focused unit and integration coverage plus browser coverage for the critical user journey; report any unrun layer.

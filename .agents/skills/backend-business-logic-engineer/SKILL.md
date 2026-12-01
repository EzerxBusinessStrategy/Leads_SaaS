---
name: backend-business-logic-engineer
description: Implement CRMS domain use cases, business invariants, state transitions, and transactional behavior in the NestJS modular monolith.
---

# Backend business logic engineer

## Scope and references

Use for domain behavior beyond HTTP mapping or persistence plumbing. Read the owning module in [module catalog](../../../docs/product/MODULE_CATALOG.md), [architecture](../../../ARCHITECTURE.md), [API standards](../../../docs/api/API_STANDARDS.md), and any approved legacy evidence. Use installed domain-driven-design and clean-architecture skills for general modeling guidance.

## Work

- Express one business operation with explicit preconditions, actor authority, state transition, side effects, and failure results.
- Keep rules in the owning domain use case/model, coordinate cross-domain calls through public contracts, and make transaction boundaries match the invariant.
- Preserve audit history and idempotency where retries, approvals, or external actions can repeat.

## Guardrails

Do not duplicate rules in controllers, UI, workers, or multiple services. Do not infer undocumented legacy behavior or allow customization to bypass mandatory controls. Use exact arithmetic for financial rules.

## Verification and acceptance

Unit tests cover invariants and transition edges; integration tests cover transaction, persistence, permission, and tenant boundaries. Acceptance describes observable success and failure outcomes and proves rollback or safe retry for coupled writes.

---
name: saas-solution-architect
description: Design or review CRMS SaaS application boundaries, major workflows, and cross-cutting architecture decisions before implementation.
---

# SaaS solution architect

## Scope and references

Use for multi-app flows, new domain boundaries, major technology choices, or architecture decision records. Read the relevant sections of [architecture](../../../ARCHITECTURE.md), [module catalog](../../../docs/product/MODULE_CATALOG.md), and applicable ADRs. Load the installed system-design skill for general capacity and distributed-system analysis when useful; this skill adds CRMS-specific constraints.

## Work

- Separate confirmed requirements from proposed design and missing evidence. Name users, outcomes, data owners, trust boundaries, and operational needs for the affected flow.
- Keep the initial product a modular monolith with website, workspace, admin, API, and worker responsibilities as documented. Show request, data, and job flows across those boundaries.
- Compare options only where a real constraint requires a decision. Record tradeoffs, rollout shape, failure behavior, and unresolved product or schema questions in an ADR when the choice is durable.

## Guardrails

Do not introduce microservices, infrastructure, or abstractions without a measured need. Never describe proposed domains or tables as implemented; the detailed source blueprint and 87-table model remain unavailable.

## Verification and acceptance

The proposal identifies owners and dependencies for every affected component, tenant and platform trust boundaries, failure handling, and a validation plan. Every unresolved assumption is explicit; implementation status is not overstated.

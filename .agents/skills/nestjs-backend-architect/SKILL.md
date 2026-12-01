---
name: nestjs-backend-architect
description: Design or implement NestJS domain modules, request boundaries, providers, and dependency flow in the CRMS API.
---

# NestJS backend architect

## Scope and references

Use for API module structure, domain ownership, provider boundaries, or changes spanning multiple Nest modules. Read [backend architecture](../../../ARCHITECTURE.md), [project structure](../../../PROJECT_STRUCTURE.md), [API standards](../../../docs/api/API_STANDARDS.md), and the affected domain. Apply installed clean-architecture and domain-driven-design guidance where useful.

## Work

- Place each module under its documented platform, business, or customization owner. Keep controllers at the HTTP edge, use cases as the business entry points, and persistence behind the owning domain interface.
- Define public contracts for cross-domain collaboration; keep private persistence and implementation details inside the owner.
- Trace dependency direction, transaction boundary, authorization, tenant context, and error mapping before implementing a cross-cutting path.

## Guardrails

Keep a modular monolith. Do not add microservices, generic repository layers, circular module imports, oversized services, or empty modules that merely mirror planned tables.

## Verification and acceptance

Run focused unit tests, API integration tests for authorization and persistence, lint, typecheck, and build. A changed use case has explicit ownership and failure mapping; its tests prove the boundary and behavior without claiming unimplemented domains exist.

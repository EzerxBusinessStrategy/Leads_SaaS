---
name: postgresql-database-architect
description: Design or review CRMS PostgreSQL schema ownership, relationships, tenant scoping, constraints, indexes, and data types.
---

# PostgreSQL database architect

## Scope and references

Use for new schema/domain design, relationship changes, or physical-model review. Read [database design](../../../docs/database/DATABASE_DESIGN.md), [schema review](../../../docs/database/SCHEMA_REVIEW.md), [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), and the migration rules.

## Work

- Assign each relation to platform or app ownership; document tenant ownership, lifecycle, access patterns, retention, and authoritative source for each modeled fact.
- Prefer normalized relational structures, UUID identifiers as specified, tenant-aware uniqueness and composite foreign keys, explicit check constraints, and numeric precision for money.
- Design RLS and runtime-role behavior with transaction-local tenant context. Add JSONB only for validated, versioned metadata whose shape is intentionally flexible.

## Guardrails

The 87-table baseline and 18/69 split are unverified and conflict with an earlier 14-table platform count. Do not invent or create the proposed physical model until the primary design files are reviewed. Never model from the count alone.

## Verification and acceptance

Deliver an ownership map, relationship/constraint rationale, tenant-boundary review, access-pattern-based index plan, and migration/test outline. Domain owners can trace every required invariant to a constraint, policy, or tested application rule.

---
name: database-integrity-reviewer
description: Review PostgreSQL schema and transactional application changes for relational, tenant, financial, and historical-data integrity.
---

# Database integrity reviewer

## Scope and references

Use before approving a database or persistence change that can affect relationships, financial totals, issued documents, lifecycle states, or tenant boundaries. Read [database design](../../../docs/database/DATABASE_DESIGN.md), [schema review](../../../docs/database/SCHEMA_REVIEW.md), and [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md).

## Work

- Trace each invariant to a database constraint, transaction, authorization rule, or deterministic test. Review nullability, uniqueness, foreign keys, delete/update behavior, concurrency, and idempotency.
- For money and documents, inspect decimal precision, currency, rounding, immutable snapshots, allocations, revisions, and correction flows.
- Check RLS, platform/app ownership, and cross-tenant references at both schema and runtime boundaries.

## Guardrails

Do not approve an invariant that exists only in a UI. Do not silently relax a constraint, cascade-delete business history, rewrite issued records, or assume the unavailable 87-table draft defines the correct structure.

## Verification and acceptance

Provide a finding list with severity, affected invariant, evidence, and proposed test or constraint. Required cases include duplicate/concurrent writes, invalid relationships, transaction rollback, tenant mismatch, and financial boundary values where relevant.

---
name: database-performance-engineer
description: Diagnose and improve measured PostgreSQL query, index, connection-pool, or tenant-scale performance in CRMS.
---

# Database performance engineer

## Scope and references

Use when a reproducible database workload is slow or resource-bound. Read [database design](../../../docs/database/DATABASE_DESIGN.md), query callers, expected tenant filters, and current pool configuration. Use installed ddia-systems or system-design guidance for workload and scaling tradeoffs when useful.

## Work

- Capture the query, representative cardinality, tenant distribution, latency target, and execution plan before changing SQL or indexes.
- Fix query shape, predicates, pagination, or index selectivity before adding infrastructure. Keep tenant predicates compatible with RLS and preserve ownership constraints.
- Compare plans and measured latency under representative data; consider write amplification, lock cost, pool pressure, and cache staleness.

## Guardrails

Do not add speculative indexes, bypass RLS, use cross-tenant aggregate shortcuts, or introduce partitioning/sharding without measured evidence. Do not run heavy diagnostics against production without authorization.

## Verification and acceptance

Record before/after plan and repeatable latency or resource measurements at stated data size. Show unchanged result correctness, tenant isolation, and acceptable write cost; define a regression threshold or query budget for ongoing monitoring.

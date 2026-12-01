---
name: application-performance-engineer
description: Diagnose and improve measured CRMS browser, Next.js, NestJS, database, or worker performance without weakening correctness or tenant isolation.
---

# Application performance engineer

## Scope and references

Use for reproducible latency, throughput, startup, rendering, memory, or queue-delay problems. Read [architecture](../../../ARCHITECTURE.md), affected route/use case, and available telemetry. Use installed high-perf-browser guidance for browser loading and rendering concerns.

## Work

- Define the user-visible metric, target, environment, data size, and baseline. Profile the slow path before editing.
- Attribute cost to network, React rendering, API work, SQL, pool/queue wait, serialization, or external calls; change the measured bottleneck and compare like-for-like.
- Preserve authorization, tenant filters, exact financial results, and failure semantics while reducing work.

## Guardrails

Do not add caches, indexes, batching, partitioning, or extra infrastructure speculatively. Cache keys and invalidation must include tenant and authorization context; avoid load tests against production without approval.

## Verification and acceptance

Provide repeatable before/after measurements, workload and environment, effect on resource use, and correctness checks. Meet the stated target or document the remaining bottleneck and evidence-based next action.

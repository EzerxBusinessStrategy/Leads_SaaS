# ADR-004: usage collection jobs on Supabase

- Status: Accepted for current usage metering
- Date: 2026-12-16

## Context

Super Admin Usage & Limits remasured every company's storage on each list and detail read. The page also refreshed every 10 seconds, so storage scans repeated while the page stayed open. The requested collection interval is every 45 minutes IST. BullMQ is the planned queue library, and it requires Redis. Current local development uses Node.js and pnpm only, and Redis is not part of that setup.

## Decision

Store usage collection jobs in `platform.usage_jobs` on the hosted Supabase PostgreSQL database. The worker enqueues one job per 45-minute IST slot, claims that job, and runs `platform_collect_tenant_usage()`. Usage APIs read the stored `platform.tenant_usage` snapshot. Email and API counters still increment when those events are recorded.

## Consequences

Storage measurement runs 32 times a day instead of on every Usage page read. Redis is unused. BullMQ remains unused until Redis is approved. Migration `0017` is applied on hosted project `dsrkpowffwtmfcwelkwa`, so usage reads return the saved snapshot and the worker can claim collection jobs. Follow-up migrations `0019`, `0020`, and `0021` keep the enqueue RPC argument name `slot` and qualify colliding SQL references.

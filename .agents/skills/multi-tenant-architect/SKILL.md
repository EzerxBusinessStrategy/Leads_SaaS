---
name: multi-tenant-architect
description: Design tenant lifecycle, identity resolution, tenant-aware data paths, and isolation controls across CRMS services.
---

# Multi-tenant architect

## Scope and references

Use when a design or change crosses tenant resolution, shared platform services, database access, caching, queues, files, search, or exports. Read [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), [authorization](../../../docs/architecture/AUTHORIZATION.md), and the relevant [database design](../../../docs/database/DATABASE_DESIGN.md).

## Work

- Trace identity authentication to trusted tenant selection, active membership, permissions, and subscription entitlement. Derive tenant identity on the server.
- For each data surface, specify how tenant scope is carried and checked: transaction-local database context on the same connection, tenant-aware keys and foreign keys, cache keys, job payloads, object paths, search documents, and exports.
- Define platform-data access separately from tenant business access, including explicit audited support grants.

## Guardrails

Never treat a client tenant ID, UI visibility, operator role, or stale job payload as authorization. Do not bypass RLS or use a table-owner role to simulate runtime isolation. Tenant context and RLS are planned and must not be claimed as implemented without code evidence.

## Verification and acceptance

Specify executable cases for same-tenant allow; cross-tenant read and write denial; absent context; inactive or revoked membership; entitlement denial; and delayed-job scope. Database isolation tests use the actual runtime role and prove no rows leak across tenants.

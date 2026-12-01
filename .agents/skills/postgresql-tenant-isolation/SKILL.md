---
name: postgresql-tenant-isolation
description: Design or verify PostgreSQL Row-Level Security, tenant-local transaction context, and tenant-safe relationships in CRMS.
---

# PostgreSQL tenant isolation

## Scope and references

Use for RLS policies, tenant context helpers, runtime database roles, tenant-scoped keys, or isolation tests. Read [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), [authorization](../../../docs/architecture/AUTHORIZATION.md), [database design](../../../docs/database/DATABASE_DESIGN.md), and database code.

## Work

- Trace the verified tenant ID from authorization through a checked-out connection and transaction-local setting to every tenant query.
- Apply fail-closed RLS to tenant-owned relations and tenant-aware composite relationships. Review views, functions, ownership, security-definer behavior, partitions, and background jobs for policy bypasses.
- Separate migration and runtime roles; verify runtime is not table owner and has no BYPASSRLS.

## Guardrails

Never use a client-provided tenant ID as the context source, execute tenant queries outside the verified transaction, disable RLS to repair a defect, or test only as a superuser/table owner.

## Verification and acceptance

Against the actual runtime role, tests prove same-tenant access and deny cross-tenant reads/writes, missing context, invalid tenant relationships, and revoked membership. Rollback and pooled-connection reuse do not leak context between requests.

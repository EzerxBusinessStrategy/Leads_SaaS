# Multi-tenancy

The system uses one shared PostgreSQL database by default. Platform data lives in the platform
schema; tenant business data lives in app. A tenant owns its records through tenant_id or a
tenant-scoped parent and composite foreign key.

## Request context

1. Authenticate the global user identity.
2. Resolve the requested company from trusted host mapping or an explicit selector.
3. Verify the user's active membership and company status.
4. Derive roles, permissions, and subscription entitlements on the server.
5. Start a database transaction, set the verified tenant ID transaction-locally on that
   connection, and execute tenant queries on the same connection.
6. Commit or roll back and release the connection.

Never treat a client-supplied tenant ID as authorization. Reject missing, inactive, or ambiguous
membership. Do not perform a tenant query outside the verified context.

## Database controls

- Apply RLS to every tenant-owned table. Fail closed when tenant context is absent.
- Use tenant-aware unique constraints and composite foreign keys where relationships are scoped.
- Runtime roles cannot own protected tables and cannot have BYPASSRLS.
- Use separate migration credentials and minimum required privileges.
- Keep platform tables under separate policies and authorization.
- Super Admin and support actions cannot bypass tenant isolation. Support grants are explicit,
  scoped, time-limited, and audited.

## Non-database surfaces

Prefix cache keys, search documents, queue payloads, storage keys, exports, and analytics with
tenant identity. Re-check current membership when a delayed job executes. Avoid cross-tenant
deduplication when it would expose existence or metadata.

## Testing boundary

For each tenant-facing operation test: same-tenant allow; cross-tenant read deny; cross-tenant
write deny; missing context deny; expired/revoked membership deny; and background job scope.
Test RLS using the actual runtime role, not a table owner or superuser.

Current code does not yet implement tenant context, RLS, authentication, or these tests.
Architecture overview: [ARCHITECTURE.md](../../ARCHITECTURE.md).

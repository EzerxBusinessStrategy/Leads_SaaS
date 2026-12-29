# Authentication and authorization

Authentication identifies a global user. Authorization is the combination of verified company
membership, company-specific permissions, resource scope, and active subscription entitlements.
The API evaluates every protected operation; UI visibility is only presentation.

## Separation of authority

- Global identity does not imply membership in every company.
- Tenant roles apply only within that company.
- Platform operator roles apply to platform administration and do not grant access to tenant
  business records.
- Support access is an explicit audited grant with purpose, scope, expiry, and revocation.

## Enforcement sequence

Authenticate the session, resolve trusted tenant selection, verify membership, derive role and
permission grants, check resource ownership and module entitlement, then execute the use case with
tenant-scoped database context. Reject by default when any required fact is missing.

Use the same authorization service for APIs, exports, background-job initiation, and file access.
Do not trust role names, permissions, company IDs, or entitlement flags supplied by the client.

Tenant administrator sign-in is implemented against hashed passwords in `platform.tenant_admins`.
Company employees created by that administrator sign in against `platform.tenant_users`. The API
verifies the hash, issues opaque session tokens, and resolves the company from that session.
Employee requests are limited to the stored feature paths; administration, logs, signatures, and
company settings stay with the company administrator. Super Admin sign-in remains a separate
platform path. See [multi-tenancy](MULTI_TENANCY.md) and [API standards](../api/API_STANDARDS.md).

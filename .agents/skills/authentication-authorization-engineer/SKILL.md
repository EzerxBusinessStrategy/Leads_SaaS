---
name: authentication-authorization-engineer
description: Implement or review CRMS identity, session, tenant membership, role/permission, support-access, or subscription-entitlement enforcement.
---

# Authentication and authorization engineer

## Scope and references

Use for sign-in, identity, session lifecycle, permission checks, tenant membership, platform roles, support grants, or entitlement enforcement. Read [authorization](../../../docs/architecture/AUTHORIZATION.md), [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), [API standards](../../../docs/api/API_STANDARDS.md), and [security](../../../SECURITY.md). Use installed security-best-practices guidance for general secure coding.

## Work

- Separate authentication from authorization. Resolve tenant selection through trusted host/configuration and verify active membership server-side.
- Evaluate role, resource scope, and current subscription entitlement in the API before the use case acts. Keep platform operator access and tenant business access separate.
- Audit scoped support access and define expiry, revocation, purpose, and actor attribution.

## Guardrails

Never trust client claims, hidden navigation, global identity, or Super Admin status as tenant access. Reject by default when membership or permission evidence is missing. Avoid logging credentials or tokens.

## Verification and acceptance

Automated cases prove allow for an entitled member and deny for unauthenticated, wrong tenant, wrong permission, inactive/revoked membership, expired support grant, and missing entitlement. Verify sensitive responses do not leak across roles or tenants.

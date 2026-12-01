# Security

## Tenant isolation

Tenant ownership is established by the API after authentication and verified membership. The
database must use tenant-scoped keys and Row-Level Security; verified tenant context must be set
transaction-locally on the same connection that runs tenant queries. Test that one tenant cannot
read or write another tenant's rows.

Platform records use separate authorization. Super Admin access does not implicitly authorize
tenant business-data access. Support access is explicit, time-limited, permission-scoped, and
audited.

## Authentication and authorization

Treat every request, uploaded file, job payload, and customization value as untrusted. Check
identity, membership, permissions, and subscription entitlements on the backend. Frontend
visibility is not a security boundary.

## Secrets and sensitive data

Keep credentials in approved secret stores or local ignored environment files. Never commit
secrets, production customer data, uploaded documents, or personally identifiable information.
Redact tokens and sensitive business data from logs and diagnostics.

## Files

Keep tenant objects in private storage with tenant-scoped keys. Issue short-lived authorized
download links; do not publish permanent object URLs or rely on obscure identifiers for access
control.

## Reporting a vulnerability

Report suspected vulnerabilities privately to the project security owner with affected paths,
impact, and safe reproduction steps. Do not publish exploit details or customer data.

This project has no public security contact configured yet.

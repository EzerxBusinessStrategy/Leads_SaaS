# API standards

The NestJS API is the single backend boundary for web apps. Planned business endpoints use the
/api/v1 prefix. The current /health endpoint is an operational scaffold only.

## Requests and responses

- Validate all path, query, body, header, and file input at runtime.
- Use stable resource names, explicit pagination, consistent filtering, and documented sorting.
- Return a consistent success shape and error shape; do not expose stack traces, SQL, or secrets.
- Publish OpenAPI from the actual controllers and contracts; do not document unimplemented routes.
- Treat retries carefully. Use idempotency for financial writes and externally retried commands.

## Authorization

Authenticate the user, resolve verified tenant membership, check permissions and subscription
entitlements, and only then execute the use case. Never use a client-supplied tenant ID, role, or
entitlement as proof. Keep platform APIs separately authorized.

## Data and errors

Controllers handle HTTP concerns. Use cases own business behavior. Persistence stays inside the
owning domain. Use centralized exception mapping for validation, unauthorized, forbidden, not
found, conflict, and unexpected failures. Include a correlation ID in safe logs.

## Files and jobs

Authorize upload and download requests; use private storage and expiring access. Validate job
contracts and tenant identity before queueing. Queue payloads are untrusted input at worker
boundaries.

No production API response contract beyond /health is implemented.

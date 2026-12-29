# ADR-021: tenant users, section access, activity logs, and signature stamps

- Status: Accepted. Migration `0050` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
- Date: 2026-12-29

## Context

Admin Users, Logs, and Signatures were browser preview screens. Only the company administrator in `platform.tenant_admins` could sign in. Demo users used a shared preview password, and signature stamps disappeared on refresh.

## Decision

- The company administrator remains in `platform.tenant_admins`. Employees are stored in `platform.tenant_users` with a unique email, scrypt password hash, and granted feature paths.
- Sign-in looks up the administrator first, then an employee. Sessions stay hashed in `platform.tenant_admin_sessions` and belong to exactly one principal.
- The tenant administrator creates employees with an email and password, and grants workspace pages. Administration and company settings pages cannot be granted to employees.
- Employee entitlements are the intersection of company grants and that user's stored paths. The API enforces those grants; hiding sidebar items is not authorization.
- Admin logs read the company's existing `platform.audit_events` rows, including sign-in, user, and signature events. Filtered paging is recorded in ADR-022.
- PNG signature stamps persist in `app.signature_stamps` with forced RLS. Bytes are returned only through authenticated API responses.

## Consequences

- Created employees can sign in to the same company workspace with the credentials set by the administrator.
- Cross-tenant user, log, and signature access is refused because the tenant ID comes from the verified session.
- Rollback restores the administrator-only session functions, then drops the new tables and RPCs.

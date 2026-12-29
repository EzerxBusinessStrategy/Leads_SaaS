# ADR-026: tenant API logs and audit logs

- Status: Accepted. Migration `0054` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
- Date: 2026-12-29

## Context

Admin Logs showed company activity from `platform.audit_events`. Administrators also need a live view of workspace API requests, including error status codes.

## Decision

- Admin Logs keeps two subsections: Audit logs at `/admin/logs` and API logs at `/admin/logs/api`.
- Audit logs keep the current search, user, module, activity, date, and paging behavior on `GET /api/v1/tenant/admin/logs`.
- Signed-in tenant API requests are written to `platform.tenant_api_request_logs` after the response, with method, path, status, duration, actor, and time. Query strings, bodies, tokens, and financial payloads are not stored.
- Log-list reads are not recorded, so live polling does not fill the table.
- `GET /api/v1/tenant/admin/api-logs` is company-administrator only. Tenant identity comes from the verified session.
- A Logs grant also opens API logs. Employees remain blocked from Admin.

## Consequences

- If the API log functions are missing, reads return unavailable and request handling continues without writing API logs.
- Hosted apply needed explicit authorization, which was given on 2026-12-29 for `0051`, `0053`, and `0054`.

# ADR-022: tenant activity log filters and pagination

- Status: Accepted. Migration `0051` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
- Date: 2026-12-29

## Context

Admin Logs listed the newest 100 `platform.audit_events` for the signed-in company. The page had no search, filters, or paging, so older events were unreachable.

## Decision

- `GET /api/v1/tenant/admin/logs` stays company-administrator only. Tenant identity still comes from the verified session.
- The list accepts `q`, `actor`, `module`, `action`, `from`, `to`, `timezone`, `limit`, and `offset`.
- Module remains derived from action and target text. Date bounds use the requested IANA time zone, or UTC when none is sent.
- Migration `0051` replaces `tenant_activity_list(uuid)` with a filtered, paged function and returns facet lists for users and activities.
- The API still keeps a newest-100 fallback if the filtered function is missing.

## Consequences

- Administrators can find older matching events on the hosted project.
- Cross-tenant log reads remain refused.
- Rollback restores the `0050` newest-100 function.

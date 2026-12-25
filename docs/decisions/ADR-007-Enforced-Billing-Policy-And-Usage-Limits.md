# ADR-007: enforced platform billing policy, usage limit action and profile defaults

- Status: Accepted. Migration `0032` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-22 with explicit user authorization, after a rolled-back dry run with an end-to-end SQL smoke test.
- Date: 2026-12-22

## Context

Super Admin Settings stored the billing policy, the usage limit action and most profile fields, but nothing read them. Tenants were created Active and never changed state, there was no renewal or plan-change operation, and the email logo was never sent.

## Decision

- **Effective status is derived in the database.** `platform.tenant_lifecycle` computes the status from `renewal_at` and the saved billing policy: a company past its renewal date is Past due (grace) for `graceDays`, then suspended. Nothing rewrites the stored status on a timer, so a policy edit applies immediately. Manual suspension stays authoritative.
- **Suspension behavior is enforced by the API.** `workspaceAccess` loads `tenant_workspace_state` for each tenant request and refuses with 403: `blocked` refuses everything, `read_only` refuses writes. It fails closed (503) if the state cannot be read. The workspace also shows notices and a blocked screen, but the API is authoritative.
- **Trial length and reminders.** New companies start as Trial for `trialDays` (0 starts Active). A reminder is flagged when the renewal is within the largest configured reminder day. Reminders are in-app only; no reminder email is sent.
- **Renewals and plan changes** are Super Admin actions (`POST /api/v1/platform/tenants/:id/renew` and `/plan`), recorded in `platform.subscription_changes` and the audit log. Daily proration is applied only to an active company with a future renewal date; otherwise none. The net amount is recorded and displayed, but it is not invoiced or collected because platform invoices are derived from the tenant row.
- **Usage limit action.** With `restrict_usage`, a company whose usage alert is "Exceeded ..." is refused writes until it is under the limit or its plan changes. With `notify_only` nothing is restricted.
- **Profile defaults.** Locale, timezone and currency are stored per company when it is created, from the saved profile. Support contacts and legal details are exposed to the workspace and fill empty lines on platform invoices. The workspace uses the currency as its default until a user chooses another.
- **Email logo** is sent as an inline (CID) attachment on invoice emails.

## Consequences

- New companies are on a trial and become read-only after trial plus grace unless Super Admin records a renewal.
- Plan changes do not alter module entitlements.
- Usage restriction is only reachable where a plan has an email or storage limit; plans currently have no API limit.
- The CID email logo is untested against the real email provider.
- Tenant organization name, email, region, and currency persist through ADR-020. Appearance, modules, workflows, and templates remain browser state except the already API-backed order workflow.
- Rollback drops `platform.subscription_changes`, the new functions and the new columns, and restores the 0029 and 0013 function bodies.
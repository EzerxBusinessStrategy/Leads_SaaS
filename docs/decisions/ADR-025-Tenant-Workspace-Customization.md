# ADR-025: tenant appearance, lead stages, and templates

- Status: Accepted. Migration `0053` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29.
- Date: 2026-12-29

## Context

Organization settings, module grants, order-tracking workflows, platform support, and lead complaints were already API-backed. Appearance, lead stages, and document templates still lived in the browser.

## Decision

- Company appearance and brand images persist in `app.workspace_appearance` and `app.workspace_appearance_assets`. Images stay private bytes and are returned only to signed-in members of that company.
- Lead pipeline stages persist in `app.lead_pipeline_stages`. A save cannot drop a stage that a live lead still uses. Lead status changes must use a saved stage when a pipeline row exists.
- Quotation, sales outreach, payment receipt, and follow-up email templates persist in `app.workspace_templates`. Defaults are returned until a company saves a template.
- Reads are available to signed-in company members. Writes require the company administrator. Tenant identity comes from the verified session.

## Consequences

- Until a company saves, the API returns the current defaults.
- Hosted apply needed explicit authorization, which was given on 2026-12-29.
- Rollback drops the new tables and RPCs. Browser drafts are not a substitute for the saved company theme.

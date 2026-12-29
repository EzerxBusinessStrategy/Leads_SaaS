# Customization architecture

Customization is tenant-owned, versioned, validated configuration. It changes presentation and
approved workflow parameters while leaving authorization, financial integrity, and mandatory
validation under platform control.

## Configuration areas

- Brand assets, colors, fonts, density, light/dark preference, and localized labels.
- Sidebar order, module names, visibility, and dashboard layout.
- Custom fields, forms, pipeline stages, and workflow states.
- Approval rules, document templates, numbering policies, and email templates.
- Locale, timezone, currency, legal entity, and company-specific business settings.

## Resolution and validation

Resolve schema defaults, product defaults, and tenant overrides in that order. Validate changes
against a versioned schema and the actor's permission before saving. Publish safe values through
CSS variables and typed UI configuration. Audit changes and preserve versions needed to explain
issued documents or historical workflow decisions.

Never execute tenant JavaScript, unrestricted SQL, or unsafe HTML. A configuration value cannot
grant permission, enable an unentitled module, skip a required approval, or rewrite an issued
financial record.

Tenant appearance, brand images, lead stages, and document templates persist through the tenant
API. Migration `0053` was applied to hosted project `dsrkpowffwtmfcwelkwa` on 2026-12-29. Billing & audit reads the
live subscription, usage meters, and company audit events. Module grants, financial rules, and
authorization stay outside tenant customization. See the overview in
[ARCHITECTURE.md](../../ARCHITECTURE.md).

# Module catalog

All modules are planned. A catalog entry indicates an ownership boundary, not a completed screen
or API. Subscription entitlements and company permissions both apply, and the API is authoritative.

## Tenant workspace

| Domain                                 | Owns                                                           |
| -------------------------------------- | -------------------------------------------------------------- |
| Authentication and workspace selection | User session, company membership, active workspace             |
| Dashboard                              | Permission-aware personal and company views                    |
| Leads and CRM                          | Lead records, pipeline, assignment, activity links             |
| Customers and contacts                 | Customer identity and contact relationships                    |
| Products and services                  | Tenant catalogue and price references                          |
| Introductions and commercial documents | Introduction, quotation, proforma, invoice, credit note        |
| Payments and collections               | Receipts, allocations, balances, reminders                     |
| Tax and currencies                     | Tenant/legal-entity tax settings and currency references       |
| E-invoices and e-way bills             | Jurisdiction-specific compliance operations                    |
| Fulfillment                            | Orders, shipments, delivery challans, tracking                 |
| Warranty                               | Coverage, claims, service history                              |
| Marketing and communications           | Campaigns, approved channels, templates, communication history |
| Tasks and activities                   | Follow-up tasks, calls, meetings, reminders                    |
| Reports and global search              | Tenant-scoped search, dashboards, exports                      |
| Organization and employees             | Company profile, legal entities, branches, teams, membership   |
| Roles and permissions                  | Company roles, grants, and access scope                        |
| Customization studio                   | Fields, layouts, stages, approvals, templates, dashboards      |
| Integrations                           | Tenant-authorized external connections and webhooks            |
| Subscription management                | Tenant-visible plan and entitlement status                     |
| Audit logs and settings                | Tenant audit views and company configuration                   |

## Platform administration

Tenant lifecycle, domains, plans, subscriptions, entitlements, platform billing, usage, support,
operator identity, and platform audit are separate platform domains. Operator controls must not
implicitly expose tenant business data.

## Background work

Email, PDF generation, document processing, imports, exports, reminders, and automation are worker
job families. Each job contract includes tenant identity when it touches tenant data and must be
idempotent or have an explicit retry policy.

For known legacy capability mapping and evidence gaps, see
[FEATURE_PARITY.md](FEATURE_PARITY.md).

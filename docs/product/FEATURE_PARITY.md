# Functional parity map

This map covers capabilities explicitly named in the supplied project brief. The legacy archive
and detailed product documents were not available, so subfeatures, calculations, validations,
permission matrices, and exact workflows remain unverified. Every capability below is planned,
not implemented.

| Existing capability named in brief | Proposed SaaS domain           | Tenant customization required                           | Status          |
| ---------------------------------- | ------------------------------ | ------------------------------------------------------- | --------------- |
| Leads                              | CRM / Leads                    | Pipelines, stages, fields, assignment, forms            | Not implemented |
| Introductions                      | Commercial documents           | Templates, numbering, approval rules                    | Not implemented |
| Quotations                         | Commercial documents           | Templates, numbering, tax, approval, terms              | Not implemented |
| Proforma invoices                  | Commercial documents           | Numbering, templates, tax, currency                     | Not implemented |
| Tax invoices                       | Commercial documents / Finance | Legal entity, tax rules, numbering, immutable snapshots | Not implemented |
| Payments                           | Payments and collections       | Payment methods, terms, allocation policy               | Not implemented |
| Credit notes                       | Commercial documents / Finance | Numbering, reason codes, tax treatment, approvals       | Not implemented |
| E-invoices                         | Compliance documents           | Jurisdiction, provider, format, numbering               | Not implemented |
| E-way bills                        | Compliance documents           | Jurisdiction, carrier and transport fields              | Not implemented |
| Delivery challans                  | Fulfillment / Compliance       | Numbering, template, branch and shipment fields         | Not implemented |
| Order tracking                     | Fulfillment                    | Status names, notifications, visibility rules           | Not implemented |
| Warranty                           | Warranty                       | Terms, duration, coverage fields, claim workflow        | Not implemented |
| Marketing                          | Marketing                      | Campaign fields, channels, templates, consent rules     | Not implemented |
| Communications                     | Communications                 | Channels, sender identity, templates, retention         | Not implemented |
| Global search                      | Search                         | Indexed modules and per-role visibility                 | Not implemented |
| Reporting                          | Reports and analytics          | Dashboards, filters, measures, export permissions       | Not implemented |
| User permissions                   | Identity and access            | Company roles, permission grants, team scope            | Not implemented |

The brief also requires organization, employees, products, contacts, tasks, audit logs,
integrations, subscription management, custom fields, layouts, workflows, approval rules,
automation, and settings. These supporting domains are in [MODULE_CATALOG.md](MODULE_CATALOG.md);
they are SaaS foundation requirements and are not claims about legacy behavior.

Before implementing a capability, inspect the legacy flow and the supplied product, UI, and
database references. Record workflows and edge cases in the owning domain document, then update
this map with evidence and a tested status.

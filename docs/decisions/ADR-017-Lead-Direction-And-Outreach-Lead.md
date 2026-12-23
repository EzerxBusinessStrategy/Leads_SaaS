# ADR-017: Lead type is inbound or outbound; outreach starts from a lead

Status: accepted (2026-12-23)

## Context

Leads already store origin (Manual entry, Website, Referral, Event, Partner). That is the source of
the lead, not whether the customer came in or the company reached out. Sales outreach could be saved
without a lead, so a lead journey could skip a required starting record.

## Decision

- A lead has `leadDirection`: `Inbound` or `Outbound`. Origin stays the source field.
- The add/edit lead form requires a lead type. Existing leads default to Inbound.
- Migration `0043_lead_direction.sql` stores the column and exposes it on lead JSON. It is not applied
  until authorized. Until then, the API treats a missing direction as Inbound.
- New sales outreach must name an existing lead. The form uses a required lead dropdown; choosing a
  lead copies recipient name, organization, email, mobile and contact person. Those fields can still
  be edited after the fetch.
- The API refuses outreach create or update without a valid lead code. Migration
  `0044_outreach_requires_lead.sql` adds the same rule in the database create/update functions. It is
  not applied until authorized. Historical outreach without a lead stay readable.

## Consequences

- Inbound and outbound leads are both entered on the lead form. Outreach no longer stands alone.
- Super Admin and tenant isolation rules are unchanged: tenant identity still comes from the verified
  session, not the request body.

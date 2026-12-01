---
name: saas-subscription-engineer
description: Implement or review CRMS platform plan, subscription lifecycle, entitlement, usage, and SaaS billing behavior.
---

# SaaS subscription engineer

## Scope and references

Use for product plans, tenant subscription state, trials, renewal, cancellation, limits, usage, platform invoices, or entitlement checks. Read [subscription architecture](../../../ARCHITECTURE.md), [authorization](../../../docs/architecture/AUTHORIZATION.md), and [database design](../../../docs/database/DATABASE_DESIGN.md).

## Work

- Define plan versions, effective dates, lifecycle transitions, grace/suspension rules, usage windows, limit semantics, and billing-provider reconciliation.
- Make the API the authority for entitlements and enforce them in each protected use case. Treat navigation as presentation only.
- Keep platform subscription accounting and payment events separate from tenant customer sales and collection ledgers.

## Guardrails

Do not grant entitlements from client data, mutate historic plan terms without versioning, or suspend unrelated tenant data without an approved policy. Avoid hardcoded plan names in domain logic.

## Verification and acceptance

Tests cover trial/active/past-due/canceled transitions, effective-date boundaries, upgrades/downgrades, usage limits, webhook duplicates, and unauthorized platform access. A tenant cannot use a feature after its entitlement expires even if the UI remains open.

---
name: integration-engineer
description: Add or change tenant-scoped CRMS integrations, webhooks, provider adapters, external credentials, or synchronization flows.
---

# Integration engineer

## Scope and references

Use for third-party APIs, inbound/outbound webhooks, external identity, messaging, tax/compliance providers, or data synchronization. Read [module catalog](../../../docs/product/MODULE_CATALOG.md), [security](../../../SECURITY.md), [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), and the owning domain contract.

## Work

- Define data ownership, tenant consent, scopes, credential lifecycle, field mapping, provider limits, retry semantics, idempotency, and reconciliation before implementation.
- Put provider-specific behavior behind the owning domain's adapter; validate inbound events and authenticate webhook signatures before processing.
- Keep credentials encrypted and tenant-scoped. Record safe correlation and audit metadata for connect, sync, revocation, and failure actions.

## Guardrails

Do not share tenant credentials or synchronization state. Never log secrets or trust a webhook based only on its URL. Do not expand data collection or permission scopes beyond the approved integration need.

## Verification and acceptance

Use provider sandbox or deterministic contract fixtures. Test signature rejection, duplicate delivery, timeout/retry, revocation, tenant separation, and partial sync recovery. Document unsupported provider states and show that failures are observable and recoverable.

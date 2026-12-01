---
name: configuration-engine-architect
description: Design safe tenant-level customization for CRMS modules, fields, branding, workflows, approvals, and templates.
---

# Configuration engine architect

## Scope and references

Use for tenant settings, module/field configuration, workflow stages, approval rules, theme resolution, or versioned templates. Read [customization architecture](../../../docs/architecture/CUSTOMIZATION.md), [authorization](../../../docs/architecture/AUTHORIZATION.md), and [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md).

## Work

- Define a versioned schema, defaults and tenant override precedence, validation, migration behavior, and audit history for each setting.
- Resolve configuration in trusted server code; publish only typed, safe values to the client. Keep permissions, entitlements, required validations, and financial rules outside tenant control.
- Specify how drafts, activation, rollback, and historical documents behave when a tenant changes a setting.

## Guardrails

Never execute tenant JavaScript, arbitrary SQL, or unsafe HTML. Configuration cannot grant access, enable an unentitled module, skip an approval, or rewrite issued financial history. Avoid a universal schema that weakens domain validation.

## Verification and acceptance

Tests cover schema validation, default fallback, version upgrade, tenant separation, unauthorized edits, invalid configuration, and safe rendering. A theme change affects only its tenant; a workflow change cannot bypass a server-side invariant.

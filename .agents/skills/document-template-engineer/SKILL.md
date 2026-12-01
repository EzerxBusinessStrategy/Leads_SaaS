---
name: document-template-engineer
description: Design safe, versioned CRMS document templates, tenant branding, preview, rendering, and issued-document reproducibility.
---

# Document template engineer

## Scope and references

Use for quotation/invoice templates, logos, typography, branded layouts, template variables, previews, or PDF rendering. Read [customization architecture](../../../docs/architecture/CUSTOMIZATION.md), [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md), and [commercial document architecture](../../../ARCHITECTURE.md).

## Work

- Define a versioned template schema, allowed variables, locale/currency formatting, asset rules, page behavior, and fallback defaults.
- Validate tenant edits and render only approved data fields. Store the template version and render inputs/snapshot needed to reproduce an issued document.
- Provide preview and validation feedback before activation; keep private assets tenant-scoped and authorized.

## Guardrails

Never evaluate arbitrary tenant code, unsafe HTML, SQL, or unbounded external URLs. A template cannot change calculations, permissions, legal-required fields, or issued history.

## Verification and acceptance

Tests cover unknown/missing variables, escaping, pagination, long labels, locale/amount formatting, tenant asset boundaries, and version reproducibility. Inspect generated previews in a browser or PDF viewer at common and edge-case page lengths before approval.

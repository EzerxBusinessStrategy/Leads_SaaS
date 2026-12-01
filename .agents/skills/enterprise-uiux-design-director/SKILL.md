---
name: enterprise-uiux-design-director
description: Shape or review end-to-end CRMS SaaS interaction design, information hierarchy, and visual direction before detailed frontend implementation.
---

# Enterprise UI/UX design director

## Scope and references

Use for a new user journey, workspace shell, cross-module experience, or high-level design review. Read [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md), [module catalog](../../../docs/product/MODULE_CATALOG.md), and the relevant routes and feature code. Use installed frontend-design and anti-ai-slop-ui skills for general design critique; this skill supplies CRMS product context.

## Work

- Start from the actor's work, frequency, data volume, permissions, and decision points. Design navigation and page hierarchy around task completion and information retrieval.
- Set density, typography, spacing, alignment, and action priority for commercial work. Use sober enterprise references such as Zoho, Linear, Stripe, and Azure as quality cues, not copied screens.
- Cover loading, empty, error, permission, and narrow-screen states alongside the primary state. Specify real behavior for every visible action.

## Guardrails

Reject decorative cards, excessive gradients, glass effects, gratuitous animation, and generic dashboard filler. Do not invent a product interaction that contradicts an available reference or implies an unimplemented capability.

## Verification and acceptance

Review the implemented journey in a browser at desktop and narrow widths. Inspect screenshots, keyboard flow, focus visibility, and console errors. Approve only when hierarchy and density support the task and every visible action has implemented behavior or is clearly unavailable.

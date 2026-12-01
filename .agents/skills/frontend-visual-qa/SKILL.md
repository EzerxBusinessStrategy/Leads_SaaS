---
name: frontend-visual-qa
description: Verify the rendered appearance and interaction quality of changed CRMS pages or components in a real browser before UI approval.
---

# Frontend visual QA

## Scope and references

Use after meaningful UI, responsive, theme, or shared-component changes. Read the requested design intent and [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md). Use installed webapp-testing for browser interaction and web-testing-visual-regression when maintaining screenshot baselines.

## Work

- Start the target app and inspect the actual changed route, not a static approximation. Capture a full-page or focused screenshot at desktop and narrow mobile dimensions; include relevant loading, empty, error, and populated states.
- Check typography, spacing, alignment, density, clipping, scroll behavior, responsive actions, tenant branding, focus states, and browser console/network failures.
- Compare to approved references or the prior baseline. Review each diff before accepting a new visual baseline.

## Guardrails

Never report visual approval from a build, source diff, or screenshot that was not opened and inspected. Do not accept a visual baseline to silence unexplained differences.

## Verification and acceptance

Attach or record screenshots for the changed states and viewport sizes. Confirm no unintended overflow, missing actions, console errors, or unexplained visual regressions; document any blocker that prevents browser review.

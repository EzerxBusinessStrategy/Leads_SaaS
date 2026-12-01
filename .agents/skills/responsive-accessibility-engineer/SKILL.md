---
name: responsive-accessibility-engineer
description: Implement or review responsive and accessible behavior in CRMS web screens, shared components, and keyboard-driven workflows.
---

# Responsive accessibility engineer

## Scope and references

Use when adding or reviewing layouts, forms, dialogs, navigation, tables, motion, or interactive components. Read [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md) and affected code. Use installed web-design-guidelines and frontend-design skills for general interface review when available.

## Work

- Verify semantic structure, accessible names, labels, error associations, focus order, visible focus, keyboard activation, and modal focus handling.
- At narrow widths, preserve task-critical data and actions with intentional reflow, responsive tables, or alternative layouts. Check zoom and long translated/company-specific labels.
- Respect reduced-motion preferences; convey state with text or shape as well as color. Test contrast for default and tenant themes.

## Guardrails

Do not suppress focus outlines, use color as the only status signal, trap focus incorrectly, or trade away core actions on mobile. Automated accessibility scans do not replace keyboard and visual inspection.

## Verification and acceptance

Run an accessibility scan on changed states and manually complete the flow by keyboard. Inspect screenshots at desktop and a narrow viewport; require no horizontal page overflow, unlabeled controls, inaccessible errors, or keyboard traps.

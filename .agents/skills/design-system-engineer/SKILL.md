---
name: design-system-engineer
description: Evolve shared CRMS design tokens, accessible UI primitives, component contracts, and tenant theme support.
---

# Design system engineer

## Scope and references

Use when changing packages/ui, packages/design-system, shared components, tokens, or theme resolution. Read [design system](../../../docs/ui-ux/DESIGN_SYSTEM.md), package source, and the relevant app consumers. Reuse installed design-system and shadcn skills for their general workflows; keep this skill focused on the repository's shared package and tenant theming.

## Work

- Check existing primitives and tokens before adding an API. Keep semantic tokens distinct from component implementation and preserve stable exports.
- Define variants for real product states and verified theme inputs. Keep branding values tenant-scoped, validated, and represented as CSS variables or typed configuration.
- Ensure keyboard, focus, semantic, disabled, error, and reduced-motion behavior at the primitive boundary.

## Guardrails

Do not generate speculative component libraries or duplicate controls inside apps. Never allow theme values to remove focus, reduce required contrast, or restyle security and permission cues ambiguously.

## Verification and acceptance

Run focused component tests, lint, typecheck, and builds for consumers. Inspect screenshots in default and tenant themes at desktop and narrow widths; check contrast, focus, overflow, and API compatibility for current consumers.

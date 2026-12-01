---
name: code-quality-reviewer
description: Review a proposed CRMS code change for correctness, ownership, maintainability, scope, and evidence before merge.
---

# Code quality reviewer

## Scope and references

Use for review of a focused change or pull request. Read root [engineering instructions](../../../AGENTS.md), [development guidelines](../../../docs/development/DEVELOPMENT_GUIDELINES.md), and the relevant app/package conventions. Use installed ponytail-review for its general review pass when available; this skill adds project-specific boundaries.

## Work

- Read the full diff and trace callers, contracts, configuration, tests, migrations, and documentation affected by the change.
- Prioritize correctness, data loss, tenant/security boundaries, financial history, broken user actions, error handling, and scope. Report findings before style preferences.
- Check whether names and ownership make the rule discoverable and whether added abstraction has real callers.

## Guardrails

Do not infer runtime success from source inspection or require unrelated refactors. Do not approve planned features described as implemented, undocumented behavior changes, or unreviewed destructive database operations.

## Verification and acceptance

Each finding cites a concrete file/behavior, consequence, and minimal correction. State relevant checks that were run and not run. A clean review means no actionable issue found in the reviewed scope, not a system-wide quality or security certification.

---
name: monorepo-architect
description: Change CRMS workspace boundaries, shared packages, dependency direction, or pnpm and Turborepo task configuration.
---

# Monorepo architect

## Scope and references

Use for workspace layout, package ownership, task graph, dependency, or build-boundary changes. Read [project structure](../../../PROJECT_STRUCTURE.md), root package manifests, pnpm-workspace.yaml, turbo.json, and the [architecture overview](../../../ARCHITECTURE.md). The installed clean-architecture skill can inform dependency direction; apply this repository's package ownership rules.

## Work

- Identify the owning app or domain before creating a package. A shared package needs at least two real consumers and one stable responsibility.
- Preserve pnpm workspace conventions, strict TypeScript, and Turbo task dependencies and caching. Keep website, workspace, admin, API, and worker responsibilities distinct.
- Inspect import direction and package exports; update scripts, lockfile, TypeScript, lint, and build configuration together when a boundary changes.

## Guardrails

Do not add a generic shared layer, duplicate an existing package, create cycles, or move business ownership into tooling packages. Do not hide an incomplete app behind a package that only re-exports it.

## Verification and acceptance

The changed package graph is acyclic, every new dependency has a named consumer, and clean install, affected lint, typecheck, tests, and builds pass. Turbo runs the required prerequisites and the lockfile matches manifests.

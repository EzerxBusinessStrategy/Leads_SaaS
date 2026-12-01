# ADR-001: pnpm workspaces and Turborepo

- Status: Accepted for the foundation
- Date: 2026-11-27

## Context

The product requires independently runnable web applications, one central API, a separate worker,
and shared packages. Separate repositories would make shared contracts and coordinated changes
harder to maintain.

## Decision

Use one pnpm workspace monorepo with Turborepo task orchestration. Each app remains a separate
deployment unit; packages are shared only through explicit workspace dependencies.

## Consequences

The repo uses one dependency lockfile and consistent tooling. CI can build only changed dependency
graphs. Teams must keep package ownership clear and avoid turning every helper into a shared
package.

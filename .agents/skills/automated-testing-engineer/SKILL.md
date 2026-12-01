---
name: automated-testing-engineer
description: Design or implement reliable unit, integration, browser, tenant-isolation, financial, and visual tests for CRMS behavior.
---

# Automated testing engineer

## Scope and references

Use when adding test coverage, fixing flaky tests, or planning a validation matrix. Read [development guidelines](../../../docs/development/DEVELOPMENT_GUIDELINES.md), [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), and existing test configuration. Reuse installed webapp-testing or Playwright guidance for browser mechanics and visual-regression guidance for baselines.

## Work

- Choose the lowest test layer that proves the invariant; add integration or browser coverage where boundaries, persistence, or user-visible behavior matter.
- Use deterministic fixtures, isolated databases, explicit tenants/roles, and stable clocks/identifiers. Cover denial paths as well as success.
- Keep visual tests limited to appearance; use semantic assertions for named behavior and inspect every baseline diff before acceptance.

## Guardrails

Do not assert that a feature works from a unit test alone when API, database, tenant, or browser boundaries are involved. Avoid shared mutable fixtures, real credentials, live customer data, and timing sleeps.

## Verification and acceptance

For changed behavior, tests fail before the fix or assert a concrete invariant after it. Cross-tenant cases use separate identities and the runtime DB role; financial cases cover precision/rounding; browser tests verify critical journeys. Record exact commands and unrun suites.

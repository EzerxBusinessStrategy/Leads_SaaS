---
name: rest-api-engineer
description: Create or change versioned CRMS REST endpoints, runtime request validation, response contracts, pagination, and OpenAPI documentation.
---

# REST API engineer

## Scope and references

Use when changing controllers, routes, DTO/contracts, API errors, pagination, or OpenAPI. Read [API standards](../../../docs/api/API_STANDARDS.md), current Nest setup, and the consuming api-client or frontend flow.

## Work

- Define resource and operation semantics, authorization and tenant context, validation, response shape, pagination/filter rules, error cases, and retry behavior before coding.
- Validate path, query, headers, body, and file input at runtime. Keep controllers thin and publish OpenAPI from implemented routes and schemas only.
- Update shared contracts and api-client callers together when a contract changes; preserve compatibility or document the versioning decision.

## Guardrails

Do not trust tenant IDs, permission flags, or entitlements from a request body. Do not expose SQL, stack traces, secrets, or unimplemented endpoints in docs. Financial writes and retried external commands require an idempotency policy.

## Verification and acceptance

Tests cover valid input, malformed input, not-found/conflict, unauthenticated and unauthorized cases, and tenant scope where applicable. Generated OpenAPI matches runtime behavior; consumers typecheck and the route's response shape is asserted.

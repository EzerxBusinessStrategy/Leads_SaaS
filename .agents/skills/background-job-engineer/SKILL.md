---
name: background-job-engineer
description: Design or implement BullMQ contracts, dispatch, worker handlers, retries, and tenant-safe asynchronous flows for CRMS.
---

# Background job engineer

## Scope and references

Use for queue producers, outbox dispatch, job payloads, worker handlers, scheduled tasks, or retry behavior. Read [background job architecture](../../../ARCHITECTURE.md), [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), and the worker package. The current worker is only a process shell.

## Work

- Define a versioned payload with tenant/resource identity, minimal necessary data, correlation ID, and idempotency key. Validate it again at the worker boundary.
- Specify retries, backoff, timeout, duplicate delivery, terminal failure, and operator recovery. Establish verified tenant context before tenant reads or writes.
- Use an outbox or equivalent transaction-safe handoff when queue publication must follow a database commit.

## Guardrails

Do not put secrets or unnecessary personal/financial data in payloads or logs. Do not assume delayed jobs retain valid membership, permissions, or entitlements. Avoid non-idempotent retries and cross-tenant queue keys.

## Verification and acceptance

Tests prove valid handling, invalid payload rejection, duplicate delivery safety, retryable and terminal failure behavior, and tenant isolation using representative jobs. Logs and failure records let operators trace a job without exposing sensitive content.

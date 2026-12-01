---
name: application-security-auditor
description: Threat-model or audit CRMS code and architecture for exploitable authorization, tenant isolation, input, credential, file, queue, and data-exposure risks.
---

# Application security auditor

## Scope and references

Use for a requested security review or a change with meaningful trust-boundary impact. Read [security](../../../SECURITY.md), [authorization](../../../docs/architecture/AUTHORIZATION.md), [multi-tenancy](../../../docs/architecture/MULTI_TENANCY.md), and affected code. Apply installed security-best-practices guidance for language-specific checks.

## Work

- Trace attacker-controlled input through authentication, tenant resolution, authorization, persistence, rendering, jobs, files, and external calls.
- Check least privilege, tenant-scoped queries/RLS, runtime validation, secrets, injection, unsafe customization, webhook verification, redacted logs, and failure behavior.
- Report each finding with evidence, exploit preconditions, impact, severity, affected boundary, and a minimal remediation and regression test.

## Guardrails

Do not probe or mutate external systems without explicit scope and authorization. Do not print secrets or customer data. Separate confirmed vulnerabilities from design gaps and unverified assumptions.

## Verification and acceptance

Every actionable finding has a reproducible safe proof or code path, severity rationale, fix owner, and test recommendation. Recheck fixes with focused tests and report remaining attack paths; do not claim a clean audit from static lint alone.

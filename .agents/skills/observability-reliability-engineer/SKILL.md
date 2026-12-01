---
name: observability-reliability-engineer
description: Design or implement CRMS health signals, structured logs, metrics, traces, alerts, SLOs, and operational recovery guidance.
---

# Observability and reliability engineer

## Scope and references

Use for runtime health, request/job correlation, metrics, tracing, alerting, reliability targets, or incident diagnosis. Read [architecture](../../../ARCHITECTURE.md), [API standards](../../../docs/api/API_STANDARDS.md), [security](../../../SECURITY.md), and current deployment assumptions.

## Work

- Tie each signal to an operator question or user-visible failure. Separate process liveness from database, queue, and storage readiness.
- Propagate safe correlation identifiers across API, database work, and BullMQ jobs. Measure request latency/error, queue age/failure, dependency health, and saturation at useful boundaries.
- Define alert thresholds, owner, runbook action, recovery verification, and data retention before adding a signal.

## Guardrails

Never log tokens, secrets, unnecessary PII, or detailed financial content. Avoid high-cardinality tenant/user labels and alerts with no responder action. Do not claim the current health endpoint verifies dependencies.

## Verification and acceptance

Tests or probes prove the signal changes for healthy and failed dependency states without exposing sensitive data. A documented operator can identify affected service, correlation path, alert action, and recovery check from the emitted evidence.

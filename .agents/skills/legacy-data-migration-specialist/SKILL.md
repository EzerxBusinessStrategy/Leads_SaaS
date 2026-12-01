---
name: legacy-data-migration-specialist
description: Plan or execute an approved migration from supplied Leads Management Portal data into the redesigned tenant-aware CRMS model.
---

# Legacy data migration specialist

## Scope and references

Use when mapping, importing, reconciling, or retiring existing portal data. Read [feature parity](../../../docs/product/FEATURE_PARITY.md), [schema review](../../../docs/database/SCHEMA_REVIEW.md), [migration guidelines](../../../docs/database/MIGRATION_GUIDELINES.md), and actual approved legacy schema/data specifications.

## Work

- Inventory source tables, identifiers, semantics, nulls, formats, ownership, dependencies, and retention. Map each field to an approved target tenant and record lossy or ambiguous transformations.
- Build a repeatable dry-run/import path with checkpoints, idempotency, error quarantine, redacted reports, reconciliation, and rollback or forward-recovery instructions.
- Validate referential consistency and business totals before cutover; rehearse with sanitized representative data.

## Guardrails

The source SQL, archive, and detailed design were unavailable during foundation setup. Do not invent mappings, import production data, expose PII, reproduce legacy schema wholesale, or connect to a remote target without explicit authorization.

## Verification and acceptance

The rehearsal reports source/target counts, rejected rows, transformation exceptions, referential checks, and financial reconciliations. Re-running a batch is safe; unresolved mappings have named owners and block cutover.

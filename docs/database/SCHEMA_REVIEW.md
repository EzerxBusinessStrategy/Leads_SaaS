# Draft schema review

## Review status

Not performed: CRMS_SaaS_PostgreSQL_Draft.sql, CRMS_SaaS_Database_Design.pdf, and
CRMS_SaaS_ER_Diagram_Atlas.pdf were not available in the workspace or matched Desktop search. No
claim is made about their table definitions, constraints, indexes, or completeness.

## Evidence and inconsistency to resolve

The project brief states an 87-table baseline. Its eight-domain count also totals 87, while its
later detailed split states 18 platform plus 69 app tables, which also totals 87. The brief's
earlier platform/onboarding count is 14; the later platform count is 18. Reconcile domain ownership
and table allocation against the actual SQL and detailed design before accepting either split.

The brief designates the detailed design and PostgreSQL draft as primary over illustrative names
in the high-level blueprint. That ordering is retained here.

## Required review when files arrive

- Compare draft SQL to the detailed design and mark each table by owner and tenant scope.
- Verify UUID keys, tenant-aware composite foreign keys, uniqueness, check constraints, and
  deletion/update behavior.
- Confirm RLS enablement and forced-RLS requirements, policy coverage, and runtime-role behavior.
- Review money precision, currency, rounding, tax snapshots, payment allocation, and issued
  document immutability.
- Check document revisions, numbering concurrency, idempotency, audit history, and status
  transitions.
- Review indexes against expected tenant-scoped reads and explainability.
- Identify sensitive data, retention rules, and safe migration/backfill paths.
- Record proposed alterations here; do not silently change the model or execute the draft.

## Initial known boundary

The foundation's only migration creates the app schema. The migration runner creates platform
schema and its migration ledger. This is scaffolding, not the approved business schema or a
production-ready database.

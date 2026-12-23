# Database-specific instructions

- Maintain one numbered SQL reference in `backend/database/` for every application
  table creation, rename, or retirement in the same change. Name new files
  `NNN_schema_table.sql`, using the next unused number (`042` after the initial snapshot). Preserve
  numbers, record the migration and verified deployment status, and keep references separate from
  executable migrations. Retain renamed or retired table references with their status in comments.
- Use PostgreSQL and ordered SQL migrations; review every change for tenant scope, RLS, financial
  precision, constraints, indexes, locks, and issued-document history.
- Keep platform and tenant-owned app data in their documented schemas. Do not execute the supplied
  draft or change an approved model silently.
- Establish verified tenant context transaction-locally on the same connection used for tenant
  reads and writes.
- Runtime roles must not own protected tables or have BYPASSRLS. Use separate migration
  credentials.
- Do not put customer records, uploaded documents, or secrets in seeds. The seed command is
  development-only.
- Do not run remote or production migrations without explicit authorization and a reviewed plan.

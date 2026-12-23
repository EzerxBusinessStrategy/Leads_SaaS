# Migration guidelines

Store ordered SQL files in packages/database/migrations with a numeric prefix and descriptive
name, for example 0002_add_customer_status.sql. Keep forward changes explicit and review them with
the domain owner.

For every application table created, renamed, or retired, update its numbered SQL reference in
`backend/database/` in the same change. Reference numbers are independent of migration
filenames and must remain stable. Record deployment status only when known for the target database.
Reference files are snapshots, not executable migrations.

## Before applying

- Confirm the target database and connection role.
- Review locks, runtime compatibility, data preservation, indexes, RLS, and rollback limits.
- Use a separate migration role; runtime credentials must not own protected tables.
- Test against an isolated disposable database with representative data.
- Obtain explicit authorization for remote or production execution.

## Safe change rules

- Prefer additive, backward-compatible changes followed by a separate cleanup after application
  code no longer uses the old shape.
- Backfill in bounded batches when table size or lock duration could matter.
- Preserve issued document values and historical snapshots.
- Avoid silent truncation, cascade deletion of business records, and irreversible type rewrites.
- Make migrations transactional when PostgreSQL supports it. Document statements that cannot run
  in a transaction.
- Do not put production data or credentials in migration files.

The local runner applies unapplied SQL files in lexical order and records their names. It defaults
to local hosts; remote hosts require ALLOW_REMOTE_DB_MIGRATIONS=true after manual review. The runner
does not prove that a migration is safe. Never enable remote execution merely to bypass a failed
local check.

Development seed SQL belongs under packages/database/seeds/dev. Keep it synthetic and
repeatable. The seed runner refuses NODE_ENV=production. No business seed data exists yet.

# Contributing

## Workflow

1. Read AGENTS.md, ARCHITECTURE.md, and the docs for the domain being changed.
2. Create a short-lived branch named feature/<topic>, fix/<topic>, or docs/<topic>.
3. Keep the diff focused; call out migrations, contract changes, and tenant-safety impact.
4. Add or update tests for changed behavior and documentation for architecture changes.
5. Run the relevant root checks and report their outcomes in the pull request.
6. Request review from an owner of the affected app, domain, or database area.

## Commit messages

Use Conventional Commit prefixes: feat, fix, docs, refactor, test, build, or chore. Keep the
subject imperative and specific, for example: fix(api): reject unverified tenant context.

## Review expectations

Reviewers check scope, data integrity, cross-tenant isolation, authorization, accessibility,
dependency changes, migrations, and whether documentation matches implemented behavior. A
successful build does not establish correct business behavior.

## Database changes

Add ordered SQL migrations and review their forward and rollback consequences. Verify constraints,
indexes, tenant keys, RLS policies, and financial precision. Do not run a migration against a
remote or production database from a developer workstation.

## Documentation

Keep ARCHITECTURE.md as the system overview and link to the detailed subject document. Update
FEATURE_PARITY.md when product capability or implementation status changes. Record durable
architecture choices in docs/decisions.

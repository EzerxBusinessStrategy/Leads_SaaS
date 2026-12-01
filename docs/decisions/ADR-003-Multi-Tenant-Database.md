# ADR-003: shared PostgreSQL database with tenant isolation

- Status: Accepted; Supabase hosted target selected; physical schema awaits review
- Date: 2026-11-27

## Context

The product must serve multiple companies from one codebase while keeping company business data
isolated. The supplied draft and ER design were not available for detailed review.

## Decision

Use one PostgreSQL database with platform and app schemas. The selected hosted target is Supabase
project `dsrkpowffwtmfcwelkwa`; application access will continue through the API and PostgreSQL
driver. Apply tenant-aware keys, composite foreign keys, Row-Level Security, and verified
transaction-local tenant context for tenant-owned data. Separate runtime and migration roles.

## Consequences

Shared operations and schema evolution are simpler than database-per-tenant by default. RLS and
runtime roles must be tested as security boundaries. This ADR does not approve the unavailable
business schema; counts and table ownership remain open until source review.

-- 019 | auth.schema_migrations
-- Owner: Supabase-managed auth schema.
-- Purpose: Auth: Manages updates to the auth system.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "auth"."schema_migrations" (
    "version" character varying(255) NOT NULL,
    CONSTRAINT "schema_migrations_pkey" PRIMARY KEY (version)
);


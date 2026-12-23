-- 029 | realtime.schema_migrations
-- Owner: Supabase-managed realtime schema.
-- Purpose: Realtime schema migration history.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: disabled; forced: no.

CREATE TABLE "realtime"."schema_migrations" (
    "version" bigint NOT NULL,
    "inserted_at" timestamp(0) without time zone DEFAULT now(),
    CONSTRAINT "schema_migrations_pkey" PRIMARY KEY (version)
);


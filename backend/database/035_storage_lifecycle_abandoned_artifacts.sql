-- 035 | storage.lifecycle_abandoned_artifacts
-- Owner: Supabase-managed storage schema.
-- Purpose: Abandoned storage lifecycle artifacts.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "storage"."lifecycle_abandoned_artifacts" (
    "bucket_id" text NOT NULL,
    "key" text NOT NULL,
    "name" text NOT NULL,
    "version" text,
    "attempted_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "lifecycle_abandoned_artifacts_pkey" PRIMARY KEY (bucket_id, key)
);

CREATE INDEX lifecycle_abandoned_artifacts_attempted_at_idx ON storage.lifecycle_abandoned_artifacts USING btree (attempted_at);

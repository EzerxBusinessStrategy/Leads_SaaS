-- 005 | auth.instances
-- Owner: Supabase-managed auth schema.
-- Purpose: Auth: Manages users across multiple sites.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "auth"."instances" (
    "id" uuid NOT NULL,
    "uuid" uuid,
    "raw_base_config" text,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    CONSTRAINT "instances_pkey" PRIMARY KEY (id)
);


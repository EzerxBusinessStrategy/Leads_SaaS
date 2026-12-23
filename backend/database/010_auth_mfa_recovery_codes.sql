-- 010 | auth.mfa_recovery_codes
-- Owner: Supabase-managed auth schema.
-- Purpose: Multi-factor recovery codes.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: disabled; forced: no.

CREATE TABLE "auth"."mfa_recovery_codes" (
    "id" uuid NOT NULL,
    "mfa_recovery_code_set_id" uuid NOT NULL,
    "code_hash" text NOT NULL,
    "consumed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "mfa_recovery_codes_mfa_recovery_code_set_id_fkey" FOREIGN KEY (mfa_recovery_code_set_id) REFERENCES auth.mfa_recovery_code_sets(id) ON DELETE CASCADE,
    CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY (id)
);

CREATE INDEX mfa_recovery_codes_set_id_idx ON auth.mfa_recovery_codes USING btree (mfa_recovery_code_set_id);


-- 009 | auth.mfa_recovery_code_sets
-- Owner: Supabase-managed auth schema.
-- Purpose: Multi-factor recovery code sets.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: disabled; forced: no.

CREATE TABLE "auth"."mfa_recovery_code_sets" (
    "id" uuid NOT NULL,
    "user_id" uuid NOT NULL,
    "mfa_factor_id" uuid NOT NULL,
    "failed_verification_count" integer DEFAULT 0 NOT NULL,
    "verification_locked_until" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "mfa_recovery_code_sets_failed_verification_count_check" CHECK (failed_verification_count >= 0),
    CONSTRAINT "mfa_recovery_code_sets_mfa_factor_id_fkey" FOREIGN KEY (mfa_factor_id) REFERENCES auth.mfa_factors(id) ON DELETE CASCADE,
    CONSTRAINT "mfa_recovery_code_sets_mfa_factor_id_key" UNIQUE (mfa_factor_id),
    CONSTRAINT "mfa_recovery_code_sets_pkey" PRIMARY KEY (id),
    CONSTRAINT "mfa_recovery_code_sets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
    CONSTRAINT "mfa_recovery_code_sets_user_id_key" UNIQUE (user_id)
);


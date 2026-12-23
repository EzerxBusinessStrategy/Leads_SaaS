-- 006 | auth.mfa_amr_claims
-- Owner: Supabase-managed auth schema.
-- Purpose: auth: stores authenticator method reference claims for multi factor authentication
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "auth"."mfa_amr_claims" (
    "session_id" uuid NOT NULL,
    "created_at" timestamp with time zone NOT NULL,
    "updated_at" timestamp with time zone NOT NULL,
    "authentication_method" text NOT NULL,
    "id" uuid NOT NULL,
    CONSTRAINT "amr_id_pk" PRIMARY KEY (id),
    CONSTRAINT "mfa_amr_claims_session_id_authentication_method_pkey" UNIQUE (session_id, authentication_method),
    CONSTRAINT "mfa_amr_claims_session_id_fkey" FOREIGN KEY (session_id) REFERENCES auth.sessions(id) ON DELETE CASCADE
);


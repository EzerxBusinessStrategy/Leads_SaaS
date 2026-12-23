-- 012 | auth.oauth_client_states
-- Owner: Supabase-managed auth schema.
-- Purpose: Stores OAuth states for third-party provider authentication flows where Supabase acts as the OAuth client.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: disabled; forced: no.

CREATE TABLE "auth"."oauth_client_states" (
    "id" uuid NOT NULL,
    "provider_type" text NOT NULL,
    "code_verifier" text,
    "created_at" timestamp with time zone NOT NULL,
    CONSTRAINT "oauth_client_states_pkey" PRIMARY KEY (id)
);

CREATE INDEX idx_oauth_client_states_created_at ON auth.oauth_client_states USING btree (created_at);


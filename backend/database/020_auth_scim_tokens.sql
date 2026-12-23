-- 020 | auth.scim_tokens
-- Owner: Supabase-managed auth schema.
-- Purpose: SCIM provisioning tokens.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: disabled; forced: no.

CREATE TABLE "auth"."scim_tokens" (
    "id" uuid NOT NULL,
    "sso_provider_id" uuid NOT NULL,
    "token_hash" text NOT NULL,
    "prefix" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "expires_at" timestamp with time zone,
    "revoked_at" timestamp with time zone,
    "last_used_at" timestamp with time zone,
    CONSTRAINT "scim_tokens_expires_at_future" CHECK (expires_at IS NULL OR expires_at > created_at),
    CONSTRAINT "scim_tokens_pkey" PRIMARY KEY (id),
    CONSTRAINT "scim_tokens_revoked_after_created" CHECK (revoked_at IS NULL OR revoked_at >= created_at),
    CONSTRAINT "scim_tokens_sso_provider_id_fkey" FOREIGN KEY (sso_provider_id) REFERENCES auth.sso_providers(id) ON DELETE CASCADE,
    CONSTRAINT "scim_tokens_token_hash_check" CHECK (token_hash ~ '^[0-9a-f]{64}$'::text)
);

CREATE INDEX scim_tokens_expires_at_idx ON auth.scim_tokens USING btree (expires_at);
CREATE INDEX scim_tokens_revoked_at_idx ON auth.scim_tokens USING btree (revoked_at);
CREATE INDEX scim_tokens_sso_provider_id_idx ON auth.scim_tokens USING btree (sso_provider_id);
CREATE UNIQUE INDEX scim_tokens_token_hash_key ON auth.scim_tokens USING btree (token_hash);


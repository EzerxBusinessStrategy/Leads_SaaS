-- 004 | auth.identities
-- Owner: Supabase-managed auth schema.
-- Purpose: Auth: Stores identities associated to a user.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "auth"."identities" (
    "provider_id" text NOT NULL,
    "user_id" uuid NOT NULL,
    "identity_data" jsonb NOT NULL,
    "provider" text NOT NULL,
    "last_sign_in_at" timestamp with time zone,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "email" text GENERATED ALWAYS AS (lower((identity_data ->> 'email'::text))) STORED,
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT "identities_pkey" PRIMARY KEY (id),
    CONSTRAINT "identities_provider_id_provider_unique" UNIQUE (provider_id, provider),
    CONSTRAINT "identities_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX identities_email_idx ON auth.identities USING btree (email text_pattern_ops);
CREATE INDEX identities_user_id_idx ON auth.identities USING btree (user_id);


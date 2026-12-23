-- 026 | auth.webauthn_challenges
-- Owner: Supabase-managed auth schema.
-- Purpose: WebAuthn challenge records.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: disabled; forced: no.

CREATE TABLE "auth"."webauthn_challenges" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid,
    "challenge_type" text NOT NULL,
    "session_data" jsonb NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    CONSTRAINT "webauthn_challenges_challenge_type_check" CHECK (challenge_type = ANY (ARRAY['signup'::text, 'registration'::text, 'authentication'::text])),
    CONSTRAINT "webauthn_challenges_pkey" PRIMARY KEY (id),
    CONSTRAINT "webauthn_challenges_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX webauthn_challenges_expires_at_idx ON auth.webauthn_challenges USING btree (expires_at);
CREATE INDEX webauthn_challenges_user_id_idx ON auth.webauthn_challenges USING btree (user_id);


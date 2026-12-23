-- 031 | storage.bucket_lifecycle_states
-- Owner: Supabase-managed storage schema.
-- Purpose: Bucket lifecycle state information.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "storage"."bucket_lifecycle_states" (
    "bucket_id" text NOT NULL,
    "generation" uuid,
    "next_run_at" timestamp with time zone,
    "claim_id" uuid,
    "claim_until" timestamp with time zone,
    "continuation" jsonb,
    "last_started_at" timestamp with time zone,
    "last_completed_at" timestamp with time zone,
    "last_success_at" timestamp with time zone,
    "last_result" jsonb,
    "failure_count" integer DEFAULT 0 NOT NULL,
    "last_error" jsonb,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "bucket_lifecycle_continuation_object_check" CHECK (continuation IS NULL OR jsonb_typeof(continuation) = 'object'::text),
    CONSTRAINT "bucket_lifecycle_failure_count_check" CHECK (failure_count >= 0),
    CONSTRAINT "bucket_lifecycle_last_result_object_check" CHECK (last_result IS NULL OR jsonb_typeof(last_result) = 'object'::text),
    CONSTRAINT "bucket_lifecycle_recovery_due_check" CHECK (next_run_at IS NOT NULL OR NOT jsonb_path_exists(COALESCE(continuation, '{}'::jsonb), '$."batch"."inFlight"'::jsonpath)),
    CONSTRAINT "bucket_lifecycle_states_bucket_id_fkey" FOREIGN KEY (bucket_id) REFERENCES storage.buckets(id) ON DELETE CASCADE,
    CONSTRAINT "bucket_lifecycle_states_pkey" PRIMARY KEY (bucket_id)
);

CREATE INDEX bucket_lifecycle_states_due_idx ON storage.bucket_lifecycle_states USING btree (next_run_at, bucket_id) WHERE (next_run_at IS NOT NULL);


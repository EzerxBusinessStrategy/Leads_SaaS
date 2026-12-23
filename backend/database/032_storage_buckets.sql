-- 032 | storage.buckets
-- Owner: Supabase-managed storage schema.
-- Purpose: Storage bucket definitions.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "storage"."buckets" (
    "id" text NOT NULL,
    "name" text NOT NULL,
    "owner" uuid,
    "created_at" timestamp with time zone DEFAULT now(),
    "updated_at" timestamp with time zone DEFAULT now(),
    "public" boolean DEFAULT false,
    "avif_autodetection" boolean DEFAULT false,
    "file_size_limit" bigint,
    "allowed_mime_types" text[],
    "owner_id" text,
    "type" storage.buckettype DEFAULT 'STANDARD'::storage.buckettype NOT NULL,
    "versioning_status" text DEFAULT 'DISABLED'::text NOT NULL,
    "lifecycle_configuration" jsonb,
    "lifecycle_configuration_generation" uuid,
    CONSTRAINT "buckets_lifecycle_configuration_pair_check" CHECK ((lifecycle_configuration IS NULL) = (lifecycle_configuration_generation IS NULL)),
    CONSTRAINT "buckets_lifecycle_configuration_shape_check" CHECK (lifecycle_configuration IS NULL OR jsonb_typeof(lifecycle_configuration) = 'object'::text AND lifecycle_configuration ? 'rules'::text AND
CASE
    WHEN jsonb_typeof(lifecycle_configuration -> 'rules'::text) = 'array'::text THEN jsonb_array_length(lifecycle_configuration -> 'rules'::text) >= 1 AND jsonb_array_length(lifecycle_configuration -> 'rules'::text) <= 1000
    ELSE false
END),
    CONSTRAINT "buckets_lifecycle_configuration_standard_only_check" CHECK (type = 'STANDARD'::storage.buckettype OR lifecycle_configuration IS NULL AND lifecycle_configuration_generation IS NULL),
    CONSTRAINT "buckets_pkey" PRIMARY KEY (id),
    CONSTRAINT "buckets_versioning_standard_only_check" CHECK (type = 'STANDARD'::storage.buckettype OR versioning_status = 'DISABLED'::text),
    CONSTRAINT "buckets_versioning_status_check" CHECK (versioning_status = ANY (ARRAY['DISABLED'::text, 'ENABLED'::text, 'SUSPENDED'::text]))
);

CREATE UNIQUE INDEX bname ON storage.buckets USING btree (name);


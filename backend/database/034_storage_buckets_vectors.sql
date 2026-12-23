-- 034 | storage.buckets_vectors
-- Owner: Supabase-managed storage schema.
-- Purpose: Storage vector bucket information.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "storage"."buckets_vectors" (
    "id" text NOT NULL,
    "type" storage.buckettype DEFAULT 'VECTOR'::storage.buckettype NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "buckets_vectors_pkey" PRIMARY KEY (id)
);


-- 039 | storage.s3_multipart_uploads_parts
-- Owner: Supabase-managed storage schema.
-- Purpose: Parts of S3-compatible multipart uploads.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "storage"."s3_multipart_uploads_parts" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "upload_id" text NOT NULL,
    "size" bigint DEFAULT 0 NOT NULL,
    "part_number" integer NOT NULL,
    "bucket_id" text NOT NULL,
    "key" text NOT NULL,
    "etag" text NOT NULL,
    "owner_id" text,
    "version" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "s3_multipart_uploads_parts_bucket_id_fkey" FOREIGN KEY (bucket_id) REFERENCES storage.buckets(id),
    CONSTRAINT "s3_multipart_uploads_parts_pkey" PRIMARY KEY (id),
    CONSTRAINT "s3_multipart_uploads_parts_upload_id_fkey" FOREIGN KEY (upload_id) REFERENCES storage.s3_multipart_uploads(id) ON DELETE CASCADE
);

CREATE INDEX idx_multipart_uploads_parts_upload_part ON storage.s3_multipart_uploads_parts USING btree (upload_id, part_number);

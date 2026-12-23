-- 028 | realtime.messages
-- Owner: Supabase-managed realtime schema.
-- Purpose: Partitioned table for Realtime messages.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "realtime"."messages" (
    "topic" text NOT NULL,
    "extension" text NOT NULL,
    "payload" jsonb,
    "event" text,
    "private" boolean DEFAULT false,
    "updated_at" timestamp without time zone DEFAULT timezone('utc'::text, clock_timestamp()) NOT NULL,
    "inserted_at" timestamp without time zone DEFAULT timezone('utc'::text, clock_timestamp()) NOT NULL,
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "binary_payload" bytea,
    "skip_broadcast" boolean DEFAULT false NOT NULL,
    "expires_at" timestamp without time zone,
    CONSTRAINT "messages_payload_exclusive" CHECK (payload IS NULL OR binary_payload IS NULL) NOT VALID,
    CONSTRAINT "messages_pkey" PRIMARY KEY (id, inserted_at)
) PARTITION BY RANGE (inserted_at);

CREATE INDEX messages_replay_index ON ONLY realtime.messages USING btree (topic, inserted_at DESC, COALESCE(expires_at, 'infinity'::timestamp without time zone)) WHERE ((extension = 'broadcast'::text) AND (private = true));


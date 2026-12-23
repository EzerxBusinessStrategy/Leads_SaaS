-- 001 | auth.audit_log_entries
-- Owner: Supabase-managed auth schema.
-- Purpose: Auth: Audit trail for user actions.
-- Source: project dsrkpowffwtmfcwelkwa; PostgreSQL metadata snapshot, 2026-12-10.
-- REFERENCE ONLY: do not run as a migration or use to recreate Supabase-managed tables.
-- Includes columns, defaults, table constraints, and non-constraint indexes.
-- Excludes policies, triggers, grants, ownership, sequences, and other dependencies.
-- Row-level security: enabled; forced: no.

CREATE TABLE "auth"."audit_log_entries" (
    "instance_id" uuid,
    "id" uuid NOT NULL,
    "payload" json,
    "created_at" timestamp with time zone,
    "ip_address" character varying(64) DEFAULT ''::character varying NOT NULL,
    CONSTRAINT "audit_log_entries_pkey" PRIMARY KEY (id)
);

CREATE INDEX audit_logs_instance_id_idx ON auth.audit_log_entries USING btree (instance_id);


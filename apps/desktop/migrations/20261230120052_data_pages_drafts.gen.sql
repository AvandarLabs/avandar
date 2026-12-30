-- Generated from supabase/migrations/20261230120052_data_pages_drafts.sql by
-- apps/desktop/scripts/gen-sqlite-migrations/. Do not edit by hand
-- unless the matching `needs hand-edit` warning calls for it.
-- Schema-shape statements emitted: 2
-- Statements dropped (RLS/funcs/triggers/data/etc.): 24
-- FK constraints dropped (target not synced to SQLite): 1
-- Statements needing hand-edit (ADD CONSTRAINT, ALTER COLUMN): 1
CREATE TABLE "data_pages__drafts" ("data_page_id" UUID NOT NULL, "document" JSONB NOT NULL, "revision" INTEGER NOT NULL, "original_config" JSONB, "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_by" UUID);

CREATE UNIQUE INDEX data_pages__drafts_pkey ON data_pages__drafts(data_page_id);

-- Generated from supabase/migrations/20261203145045_crosswalk_layout_visibility.sql by
-- apps/desktop/scripts/gen-sqlite-migrations/. Do not edit by hand
-- unless the matching `needs hand-edit` warning calls for it.
-- Schema-shape statements emitted: 2
-- Statements dropped (RLS/funcs/triggers/data/etc.): 41
-- FK constraints dropped (target not synced to SQLite): 0
-- Statements needing hand-edit (ADD CONSTRAINT, ALTER COLUMN): 0
DROP INDEX IF EXISTS "idx_crosswalks__datasets__layout_id";

CREATE INDEX idx_crosswalks__datasets__layout_id_dataset_id ON crosswalks__datasets(layout_id, dataset_id);

-- Generated from supabase/migrations/20261221232649_found_locations_pagination_index.sql by
-- apps/desktop/scripts/gen-sqlite-migrations/. Do not edit by hand
-- unless the matching `needs hand-edit` warning calls for it.
-- Schema-shape statements emitted: 1
-- Statements dropped (RLS/funcs/triggers/data/etc.): 0
-- FK constraints dropped (target not synced to SQLite): 0
-- Statements needing hand-edit (ADD CONSTRAINT, ALTER COLUMN): 0
CREATE INDEX datasets__geocoded_addresses__dataset_id_id_idx ON datasets__geocoded_addresses(dataset_id, id);

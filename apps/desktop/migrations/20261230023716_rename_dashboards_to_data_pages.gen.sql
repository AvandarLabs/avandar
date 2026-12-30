-- Generated from supabase/migrations/20261230023716_rename_dashboards_to_data_pages.sql by
-- apps/desktop/scripts/gen-sqlite-migrations/. Do not edit by hand
-- unless the matching `needs hand-edit` warning calls for it.
-- Schema-shape statements emitted: 9
-- Statements dropped (RLS/funcs/triggers/data/etc.): 129
-- FK constraints dropped (target not synced to SQLite): 0
-- Statements needing hand-edit (ADD CONSTRAINT, ALTER COLUMN): 0
ALTER TABLE dashboards RENAME TO data_pages;

DROP INDEX idx_dashboards__slug;

DROP INDEX idx_dashboards__workspace_owner;

DROP INDEX dashboards__slug_unique_when_public;

DROP INDEX dashboards__slug_unique_per_workspace_when_internal;

CREATE INDEX idx_data_pages__slug ON data_pages(slug);

CREATE INDEX idx_data_pages__workspace_owner ON data_pages(workspace_id, owner_id);

CREATE UNIQUE INDEX data_pages__slug_unique_when_public ON data_pages(slug) WHERE visibility = 'public' AND NOT slug IS NULL;

CREATE UNIQUE INDEX data_pages__slug_unique_per_workspace_when_internal ON data_pages(workspace_id, slug) WHERE visibility = 'workspace' AND NOT slug IS NULL;

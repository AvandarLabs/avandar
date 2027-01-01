/*
 * Source of truth for which Supabase tables the desktop mirrors to local
 * SQLite. The Postgres -> SQLite migration generator reads this manifest
 * and hard-errors when it encounters a CREATE/ALTER TABLE statement for a
 * table that is not listed in either set; the snapshot bootstrap reads it
 * to know which tables to pull on first launch.
 *
 * Edit when adding a new table to `supabase/migrations/`:
 *   - User-owned artifact the desktop must render offline -> add to
 *     ACTIVE_TABLES.
 *   - Collaborative state, server-of-truth data, billing, audit, or
 *     permissions glue -> add to EXCLUDED_TABLES.
 *
 * Defaulting to "conservative" (excluded) is safer; the desktop just won't
 * be able to render that table's data offline until it is promoted to
 * ACTIVE_TABLES with a per-row sync strategy.
 *
 * Today's split (every entry is a judgment call, review in the PR):
 *   - ACTIVE: dataset definitions and their per-format detail rows,
 *     catalog listings and their drives, data pages and `data_pages__drafts`,
 *     concepts + their statuses, attributes, and attribute mappings, data
 *     dictionaries and their contents, the dictionary bindings of dataset
 *     columns, the location settings and found locations of datasets,
 *     crosswalks and their contents, individuals, user profile, plus
 *     `workspaces` and `workspace_memberships` so the workspace picker
 *     renders offline.
 *   - EXCLUDED: collaborative invitation state, permissions tables,
 *     billing, sensitive OAuth tokens, admin-only signups, legacy role
 *     tables, the web-only `dexie_dbs` tracker, web GIS `maps`, and case
 *     activity (`comments`, `comment_reactions`, `comment_mentions`,
 *     `comment_gadget_refs`, `comment_revisions`, `activity_events`), and
 *     address lookup usage.
 */

/**
 * Tables that exist in the current Postgres schema and that the desktop
 * mirrors to local SQLite. New syncable tables should land here.
 */
const ACTIVE_TABLES = [
  "datasets",
  "dataset_columns",
  "datasets__csv_file",
  "datasets__google_sheets",
  "datasets__open_data",
  "datasets__pdf_file",
  "datasets__virtual",
  "datasets__xlsx_file",
  "datasets__postgres_table",
  "data_catalog_listings",
  "data_catalog_listings__relation_columns",
  "data_catalog_drives",
  "data_pages",
  "data_pages__drafts",
  "concepts",
  "concept_statuses",
  "data_dictionaries",
  "data_dictionaries__code_lists",
  "data_dictionaries__entries",
  "data_dictionaries__entry_codings",
  "dataset_columns__dictionary_bindings",
  "datasets__geocoding_bindings",
  "datasets__geocoded_addresses",
  "crosswalks",
  "crosswalks__layouts",
  "crosswalks__columns",
  "crosswalks__datasets",
  "crosswalks__mappings",
  "concept_attributes",
  "attribute_mappings__dataset_column",
  "attribute_mappings__manual_entry",
  "individuals",
  "user_profiles",
  "workspaces",
  "workspace_memberships",
] as const;

/*
 * Tables that USED TO exist in the Postgres schema and were syncable
 * while they were live, but have since been dropped or renamed.
 *
 * Why keep them?
 *
 * The migration generator processes the full Postgres history one file
 * at a time. Early migrations contain CREATE TABLE / ALTER TABLE /
 * CREATE INDEX statements for these tables, and intermediate migrations
 * may reference them in FK clauses before the final DROP TABLE lands.
 * If a deprecated name disappears from the manifest, the generator
 * hard-errors with "uncategorised table" the moment it walks past one
 * of those historical statements - even though the runtime SQLite
 * schema will never see the table.
 *
 * Listing the historical names here lets the generator recognise the
 * statements as syncable-at-the-time, transpile them, and emit them
 * to the matching `.gen.sql`. The SQLite migration runner then
 * applies the CREATE-then-eventually-DROP pair the same way Postgres
 * did, so the local schema stays in step with what Postgres ended up
 * with.
 *
 * Add an entry here when a Postgres migration drops a table that was
 * previously in ACTIVE_TABLES. Never remove an entry - that breaks
 * historical-migration parsing.
 */
const DEPRECATED_TABLES = [
  // Renamed to `data_pages`. Both names have to be known, so that the files
  // before and after the rename are divided the same way.
  "dashboards",
  // Dropped by 20250929162612 ("Adding support for optimized datasets"),
  // replaced by the unified datasets / datasets__csv_file model.
  "datasets__local_csv",
  // Renamed to `datasets__xlsx_file` by 20260504000020. Both names
  // need to be recognised so the rename ALTER TABLEs partition
  // cleanly.
  "datasets__xls_file",
  // Dropped by 20250929162612, folded into the unified datasets model.
  "entity_field_values",
  // Dropped by 20251101021213 ("Added aggregation support for value
  // extractors"); aggregation was re-implemented without a dedicated
  // table.
  "value_extractors__aggregation",
  // Renamed by 20260817020322 ("Renamed entity domain to Description Logic
  // nomenclature"). The old names have to stay recognisable so the whole
  // pre-rename history, and the rename ALTER TABLEs themselves, partition
  // cleanly:
  //   entity_configs       -> concepts
  //   entity_field_configs -> concept_attributes
  //   entities             -> individuals
  //   value_extractors__dataset_column_value
  //                        -> attribute_mappings__dataset_column
  //   value_extractors__manual_entry
  //                        -> attribute_mappings__manual_entry
  "entity_configs",
  "entity_field_configs",
  "entities",
  "value_extractors__dataset_column_value",
  "value_extractors__manual_entry",
  // Renamed by 20261017112819 ("rename catalog_entries to
  // catalog_listings") and then by 20261017121944 ("rename catalog_listings
  // to data_catalog_listings"). The old names have to stay recognisable so
  // the whole pre-rename history, and both rename ALTER TABLEs themselves,
  // partition cleanly:
  //   catalog_entries__open_data      -> catalog_listings__open_data
  //                                   -> data_catalog_listings
  //   catalog_entries__dataset_column -> catalog_listings__dataset_column
  //                                   -> data_catalog_listings
  //                                      __relation_columns
  "catalog_entries__open_data",
  "catalog_entries__dataset_column",
  "catalog_listings__open_data",
  "catalog_listings__dataset_column",
] as const;

/**
 * Tables that the desktop mirrors to local SQLite. Union of
 * {@link ACTIVE_TABLES} (still in the live schema) and
 * {@link DEPRECATED_TABLES} (referenced by Postgres migration history,
 * preserved here so the generator's per-file partition step does not
 * hard-error on legacy DDL).
 *
 * For now, syncing is a one-shot Supabase REST pull on first launch;
 * incremental sync layers on top later.
 */
export const SYNCABLE_TABLES = [
  ...ACTIVE_TABLES,
  ...DEPRECATED_TABLES,
] as const;

/**
 * Tables that the desktop intentionally does not mirror. Listed explicitly
 * so the migration generator can distinguish "deliberately excluded" from
 * "unhandled new table" and hard-error on the latter.
 *
 * Same rule as {@link DEPRECATED_TABLES}: an entry stays here even after the
 * table is dropped from the live schema. The generator walks the full Postgres
 * history one file at a time, so a name that disappears from this list makes
 * every historical CREATE / ALTER / CREATE INDEX for it partition as
 * "uncategorised table" and hard-errors the whole run.
 */
export const EXCLUDED_TABLES = [
  // Publishing needs a connection, so its settings are read online.
  "data_pages__publish_settings",
  // Checked by the server while someone signs up.
  "disposable_email_domains",
  // Work that runs on our servers.
  "background_jobs",
  "background_jobs__claims",
  "background_jobs__payloads",
  "dexie_dbs",
  "subscriptions",
  "tokens__google",
  "usage_analytics_events",
  "user_roles",
  // Dropped by 20260815141744 ("analytics growth events and waitlist
  // removal"). Retained because 20251120033342, 20251122032910 and
  // 20251124021247 still contain its DDL.
  "waitlist_signups",
  "workspace_invites",
  "role_groups",
  "role_group_app_roles",
  "user_app_roles",
  "user_groups",
  "user_group_memberships",
  "resource_user_group_tags",
  "resource_shares",
  // Web GIS maps are not mirrored to desktop SQLite yet.
  "maps",
  // A map's displacement salt: server-only, and readable only by map editors.
  "map_jitter_salts",
  // Web-only first-run tutorial/onboarding progress; nothing the desktop
  // needs to render offline.
  "user_nux_progress",
  // Case activity: collaborative, server-of-truth, and audit data. The
  // desktop does not render case comments offline.
  "activity_events",
  "comment_gadget_refs",
  "comment_mentions",
  "comment_reactions",
  "comment_revisions",
  "comments",
  // A saved connection's secret pointer is meaningless offline, and the
  // desktop shell cannot proxy a live Postgres connection either.
  "connections",
  "connections__postgres",
  // Pipeline crawl state, written by the pipeline server with the service
  // role. Nothing the desktop renders.
  "pipeline_scope_checkpoints",
  // Pipeline execution history, written with the service role for audit and
  // debugging. Nothing the desktop renders.
  "pipeline_executions",
  "pipeline_execution_scopes",
  // Plugin installs, their data slot bindings, and the content they imported
  // are not mirrored to desktop SQLite yet.
  "plugin_installations",
  "plugin_data_slot_bindings",
  "plugin_content_imports",
  // The open data catalog's unfiltered facet counts, recounted on the server
  // after each pipeline run. Derived from `data_catalog_listings`, which the
  // desktop already mirrors and can count itself.
  "data_catalog_facet_counts",
  // Address lookups spent per workspace per UTC day. The server writes it
  // and checks the monthly allowance against it, which needs a network.
  "workspaces__geocoding_usage",
] as const;

/**
 * Narrowed literal union of every table the desktop syncs. Useful for
 * downstream code that wants to switch on table name with exhaustiveness.
 */
export type SyncableTable = (typeof SYNCABLE_TABLES)[number];

/** Narrowed literal union of every table deliberately excluded from sync. */
export type ExcludedTable = (typeof EXCLUDED_TABLES)[number];

/**
 * True iff `tableName` is mirrored to local SQLite on desktop.
 *
 * @param tableName - Snake-case Postgres table name to check.
 * @returns Whether the table appears in {@link SYNCABLE_TABLES}.
 */
export function isSyncable(tableName: string): boolean {
  return (SYNCABLE_TABLES as readonly string[]).includes(tableName);
}

/**
 * True iff `tableName` is deliberately excluded from the desktop sync.
 * Used by the migration generator to distinguish "skip this statement"
 * from "this table has never been categorised, fail loudly".
 *
 * @param tableName - Snake-case Postgres table name to check.
 * @returns Whether the table appears in {@link EXCLUDED_TABLES}.
 */
export function isExcluded(tableName: string): boolean {
  return (EXCLUDED_TABLES as readonly string[]).includes(tableName);
}

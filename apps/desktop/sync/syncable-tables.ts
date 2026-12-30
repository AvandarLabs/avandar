/*
 * Source of truth for which Supabase tables the desktop mirrors to local
 * SQLite. The SQLite baseline generator reads this manifest and hard-errors
 * on a `public` table in `supabase/schemas/` that neither list names; the
 * snapshot bootstrap reads it to know which tables to pull on first launch.
 * Both lists name only tables the schema declares today.
 *
 * Edit when adding a table to `supabase/schemas/`:
 *   - User-owned artifact the desktop must render offline -> add to
 *     SYNCABLE_TABLES.
 *   - Collaborative state, server-of-truth data, billing, audit, or
 *     permissions glue -> add to EXCLUDED_TABLES.
 *
 * Defaulting to "conservative" (excluded) is safer; the desktop just won't
 * be able to render that table's data offline until it is promoted to
 * SYNCABLE_TABLES with a per-row sync strategy.
 *
 * Today's split (every entry is a judgment call, review in the PR):
 *   - SYNCABLE: dataset definitions and their per-format detail rows,
 *     catalog listings and their drives, dashboards, concepts + their
 *     statuses, attributes, and attribute mappings, data dictionaries and
 *     their contents, the dictionary bindings of dataset columns, the
 *     location settings and found locations of datasets, crosswalks and
 *     their contents, individuals, user profile, plus
 *     `workspaces` and `workspace_memberships` so the workspace picker
 *     renders offline.
 *   - EXCLUDED: collaborative invitation state, permissions tables,
 *     billing, sensitive OAuth tokens, the web-only `dexie_dbs` tracker,
 *     web GIS `maps`, case activity (`comments`, `comment_reactions`,
 *     `comment_mentions`, `comment_gadget_refs`, `comment_revisions`,
 *     `activity_events`), server jobs, and address lookup usage.
 */

/**
 * Tables the desktop mirrors to local SQLite. The baseline generator creates
 * them and the snapshot bootstrap pulls their rows from Supabase REST.
 */
export const SYNCABLE_TABLES = [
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
  "dashboards",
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

/**
 * Tables that the desktop intentionally does not mirror. Listed explicitly
 * so the baseline generator can tell "deliberately excluded" from "new table
 * nobody has categorised" and hard-error on the latter.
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
  "workspace_invites",
  "role_groups",
  "role_group_app_roles",
  "user_groups",
  "user_group_memberships",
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
  // Jobs the job server runs outside a request, with their claims and
  // inputs. Following their progress needs a network.
  "background_jobs",
  "background_jobs__claims",
  "background_jobs__payloads",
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

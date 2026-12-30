/**
 * Frozen tables used by the legacy snapshot and SQLite baseline. New clients
 * are discovered through the catalog. This list goes away with
 * apps/desktop/main.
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

/** Table names mirrored by the legacy desktop snapshot. */
export type SyncableTable = (typeof SYNCABLE_TABLES)[number];

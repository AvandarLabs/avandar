type ColumnsByTable = Readonly<Partial<Record<string, readonly string[]>>>;

/** The tables of which one row is a whole record, so that it can be copied. */
export const COPYABLE_TABLES: readonly string[] = ["dashboards", "maps"];

/**
 * The columns that publish a record or hold its link, by table. Nothing brings
 * them back: they are neither restored nor copied.
 */
export const PUBLICATION_COLUMNS: ColumnsByTable = {
  dashboards: [
    "is_public",
    "slug",
    "snapshot_revision",
    "snapshot_transition_kind",
    "snapshot_transition_prior_revision",
    "snapshot_transition_prior_visibility",
    "snapshot_transition_revision",
    "snapshot_transition_target_visibility",
    "visibility",
  ],
  maps: ["is_public", "slug"],
  workspaces: ["slug"],
};

/**
 * The columns that say who owns or wrote a record, or who may open it, by
 * table. They are never restored.
 */
export const ACCESS_COLUMNS: ColumnsByTable = {
  comment_reactions: ["user_id"],
  comments: ["author_user_id"],
  concepts: ["owner_id"],
  crosswalks: ["owner_id", "owner_profile_id"],
  dashboards: ["is_restricted", "owner_id", "owner_profile_id"],
  data_dictionaries: ["owner_id", "owner_profile_id"],
  datasets: ["is_restricted", "owner_id", "owner_profile_id"],
  maps: ["is_restricted", "owner_id", "owner_profile_id"],
  workspaces: ["owner_id"],
};

/** What `loadQueryRelations` test doubles return when they load nothing. */

/** A finished load that read no location sources. */
export const NO_LOADED_QUERY_RELATIONS = {
  locationSources: { isVerified: false, sources: [] },
  snapshotProofsByDatasetId: {},
} as const;

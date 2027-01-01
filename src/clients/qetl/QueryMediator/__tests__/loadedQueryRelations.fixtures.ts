/** What `loadQueryRelations` test doubles return when they load nothing. */

/** A finished load that read no location sources. */
export const NO_LOADED_QUERY_RELATIONS = {
  /** No sources were read, so none are verified. */
  locationSources: { isVerified: false, sources: [] },
  /** No dataset's locations were read. */
  snapshotProofsByDatasetId: {},
} as const;

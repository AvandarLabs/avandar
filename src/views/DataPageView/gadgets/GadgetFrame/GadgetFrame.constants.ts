/** Filter scope for a gadget with no active filters. */
export const EMPTY_FILTER_SCOPE = {
  /** Filters applied to the gadget query. */
  applied: [],
  /** Filters the gadget query could not apply. */
  skipped: [],
} as const;

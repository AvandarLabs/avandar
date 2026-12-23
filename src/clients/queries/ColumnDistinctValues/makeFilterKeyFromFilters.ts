import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";

/**
 * The query-key segment for a column's filter state. Pending filters share the
 * `pending-filters` key, filters with no rules share the empty key, and any
 * other filters are keyed by their JSON.
 *
 * @param options The saved filters and whether edits to them are pending.
 * @returns The key segment that identifies the filter state.
 */
export function makeFilterKeyFromFilters(
  options: Readonly<{
    filters: StructuredQuery.FilterGroup | undefined;
    hasPendingFilters: boolean | undefined;
  }>,
): string {
  if (options.hasPendingFilters) {
    return "pending-filters";
  }
  return options.filters && options.filters.rules.length > 0
    ? JSON.stringify(options.filters)
    : "";
}

import type { RunQetlQueryOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/**
 * Whether a query builds its virtual datasets from their SQL instead of
 * serving rows loaded earlier. A query with an assertion always does, since
 * earlier rows carry no plan to check.
 */
export function isRebuildingVirtualDatasets(
  options: Readonly<
    Pick<RunQetlQueryOptions, "assertQueryRelations" | "rebuildVirtualDatasets">
  >,
): boolean {
  return (
    options.rebuildVirtualDatasets === true ||
    options.assertQueryRelations !== undefined
  );
}

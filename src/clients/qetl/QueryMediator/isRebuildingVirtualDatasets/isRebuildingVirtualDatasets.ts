import type { RunQetlQueryOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/**
 * Whether a query builds its virtual datasets from their SQL instead of
 * serving rows loaded earlier. Cached rows cannot establish which nested
 * definitions or relation plans produced them, so callers checking either
 * need a rebuild.
 */
export function isRebuildingVirtualDatasets(
  options: Readonly<
    Pick<
      RunQetlQueryOptions,
      | "assertQueryRelations"
      | "rebuildVirtualDatasets"
      | "virtualDatasetSnapshot"
    >
  >,
): boolean {
  return (
    options.rebuildVirtualDatasets === true ||
    options.virtualDatasetSnapshot !== undefined ||
    options.assertQueryRelations !== undefined
  );
}

import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

/**
 * Creates an empty per-rebuild column catalog cache for
 * `createNestedQueryContext`, so nested virtual dataset rebuilds share fresh
 * column, binding, and code-list reads.
 */
export function createFreshColumnCatalog(): FreshColumnCatalog {
  return {
    columnsByDatasetId: new Map(),
    bindingsByDatasetId: new Map(),
    codeListsById: new Map(),
  };
}

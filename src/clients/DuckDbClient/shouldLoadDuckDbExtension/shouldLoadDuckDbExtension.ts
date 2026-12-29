/** An extension DuckDB-WASM downloads from `extensions.duckdb.org` on use. */
export type DuckDbNetworkExtension = "excel" | "spatial";

/**
 * Whether DuckDB-WASM may `LOAD` an extension from `extensions.duckdb.org`.
 *
 * The `disable-duckdb-spatial` flag turns off `spatial` only, so workbooks
 * still import when it is on. No extension loads in the pthread bundle, which
 * `selectBundle` should never choose. Called only by
 * `makeDuckDbConnectionManager`.
 */
export function shouldLoadDuckDbExtension({
  extensionName,
  isDisableDuckDbSpatialFlagEnabled,
  hasPthreadWorker,
}: {
  extensionName: DuckDbNetworkExtension;
  isDisableDuckDbSpatialFlagEnabled: boolean;
  hasPthreadWorker: boolean;
}): boolean {
  const isDisabledByFlag =
    extensionName === "spatial" && isDisableDuckDbSpatialFlagEnabled;
  return !isDisabledByFlag && !hasPthreadWorker;
}

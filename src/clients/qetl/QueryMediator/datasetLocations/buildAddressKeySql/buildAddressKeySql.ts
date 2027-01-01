import { buildAddressTextSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressTextSql/buildAddressTextSql";

/**
 * Builds the DuckDB expression for an address key: the address text,
 * lowercased. The read that collects a dataset's distinct addresses and the
 * load step that joins found locations back to rows both use it, which is
 * what keeps the two matching. Build it over the stored column names,
 * before any rename, so editing a column never changes a key.
 *
 * @param columnSqls The address columns, already quoted for DuckDB, most
 *   specific first. One to MAX_ADDRESS_COLUMNS of them.
 * @returns A DuckDB VARCHAR expression, null when the joined address text is
 *   empty or only whitespace.
 */
export function buildAddressKeySql(columnSqls: readonly string[]): string {
  return `lower(${buildAddressTextSql(columnSqls)})`;
}

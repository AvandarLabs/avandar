import { buildAddressPartSql } from "@/clients/qetl/QueryMediator/datasetLocations/buildAddressPartSql/buildAddressPartSql";
import { MAX_ADDRESS_COLUMNS } from "$/utils/geocoding/geocoding.constants";

function _assertAddressColumnCount(columnCount: number): void {
  if (columnCount < 1 || columnCount > MAX_ADDRESS_COLUMNS) {
    throw new Error(
      `Expected 1 to ${MAX_ADDRESS_COLUMNS} address columns, got ${columnCount}`,
    );
  }
}

/**
 * Builds the DuckDB expression for an address as written: each column's
 * normalized part, blank parts dropped, the rest joined with ", " in the
 * order given. DuckDB's `concat_ws` skips null inputs, which is how blank
 * parts drop out. The review list shows this text, and
 * `buildAddressKeySql` lowercases it into the key.
 *
 * @param columnSqls The address columns, already quoted for DuckDB, most
 *   specific first. One to MAX_ADDRESS_COLUMNS of them.
 * @returns A DuckDB VARCHAR expression, null when every part is blank.
 */
export function buildAddressTextSql(columnSqls: readonly string[]): string {
  _assertAddressColumnCount(columnSqls.length);
  const nonBlankPartSqls = columnSqls.map((columnSql) => {
    return `NULLIF(${buildAddressPartSql(columnSql)}, '')`;
  });
  return `NULLIF(concat_ws(', ', ${nonBlankPartSqls.join(", ")}), '')`;
}

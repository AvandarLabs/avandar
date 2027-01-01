import Papa from "papaparse";
import { match } from "ts-pattern";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import type { RelationCsvReader } from "$/models/relations/SourceWrapper/SourceWrapper.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const INVALID_POSTGRES_CSV_HEADER_ERROR =
  "Postgres CSV response has an invalid header";

type ReadRelationCsvOptions = Parameters<RelationCsvReader>[0] & {
  datasetDuckDbLease: DatasetDuckDbLease;
};

function _validateHeaderRow(headerRow: readonly unknown[]): string[] {
  if (headerRow.length === 0) {
    throw new Error(INVALID_POSTGRES_CSV_HEADER_ERROR);
  }
  const seenNormalizedNames = new Set<string>();
  return headerRow.map((columnName) => {
    if (typeof columnName !== "string" || columnName.trim().length === 0) {
      throw new Error(INVALID_POSTGRES_CSV_HEADER_ERROR);
    }
    const normalizedName = columnName.toLowerCase();
    if (seenNormalizedNames.has(normalizedName)) {
      throw new Error(INVALID_POSTGRES_CSV_HEADER_ERROR);
    }
    seenNormalizedNames.add(normalizedName);
    return columnName;
  });
}

/**
 * Reads and validates the physical column names from the first logical record
 * of a Postgres CSV response, preserving exact spelling and header order.
 * Throws a fixed safe error when the header is missing, malformed, contains
 * empty names, or repeats column names.
 *
 * Used by `readRelationCsv` for `"source-schema"` relations.
 */
export function readPostgresCsvHeader(csvText: string): string[] {
  const parsed = Papa.parse<string[]>(csvText, {
    header: false,
    preview: 1,
    delimiter: ",",
    quoteChar: '"',
    escapeChar: '"',
    dynamicTyping: false,
    skipEmptyLines: false,
    fastMode: false,
  });
  if (parsed.errors.length > 0) {
    throw new Error(INVALID_POSTGRES_CSV_HEADER_ERROR);
  }
  const headerRow = parsed.data[0];
  if (!Array.isArray(headerRow)) {
    throw new Error(INVALID_POSTGRES_CSV_HEADER_ERROR);
  }
  return _validateHeaderRow(headerRow);
}

/**
 * Loads the CSV with every column named in its returned header as text, in
 * header order, so no column takes a type DuckDB guessed from its values.
 * Relation loading then casts each column to the type the dataset stores.
 */
async function _readStoredColumnsAsText(
  options: Readonly<ReadRelationCsvOptions>,
): Promise<{ parquetBlob: Blob }> {
  const headerColumns = readPostgresCsvHeader(options.csvText);
  const loadedCsv = await DuckDbClient.loadCsv({
    tableName: options.datasetId,
    fileText: options.csvText,
    datasetDuckDbLease: options.datasetDuckDbLease,
    columns: headerColumns.map((columnName) => {
      return [columnName, "VARCHAR"] as const;
    }),
  });
  return { parquetBlob: loadedCsv.parquetData };
}

/** Loads the CSV with DuckDB inferring each column's type from its values. */
async function _readInferringTypes(
  options: Readonly<ReadRelationCsvOptions>,
): Promise<{ parquetBlob: Blob }> {
  const loadedCsv = await DuckDbClient.loadCsv({
    tableName: options.datasetId,
    fileText: options.csvText,
    datasetDuckDbLease: options.datasetDuckDbLease,
  });
  return { parquetBlob: loadedCsv.parquetData };
}

/**
 * Reads a live source's acquired CSV into Parquet, typing its columns the
 * way the wrapper that acquired it declared: a source whose schema declares
 * its types is read as text using the returned CSV header and cast during
 * relation loading, and any other source has its types inferred from the
 * values, the same reader its import used.
 *
 * @returns The rows as Parquet, still to be cast by relation loading.
 */
export async function readRelationCsv(
  options: Readonly<ReadRelationCsvOptions>,
): Promise<{ parquetBlob: Blob }> {
  return await match(options.columnTypes)
    .with("source-schema", () => {
      return _readStoredColumnsAsText(options);
    })
    .with("inferred", () => {
      return _readInferringTypes(options);
    })
    .exhaustive();
}

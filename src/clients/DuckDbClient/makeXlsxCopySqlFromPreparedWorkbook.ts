import { escapeSqlSingleQuotedLiteral } from "./duckDbSqlText";
import type { DuckDbColumnSchema } from "./DuckDbClient.types";

const ALLOWED_TYPES = new Set([
  "VARCHAR",
  "BIGINT",
  "DOUBLE",
  "BOOLEAN",
  "DATE",
  "TIMESTAMP",
]);

/** Builds strict CSV-to-Parquet SQL from the prepared workbook schema. */
export function makeXlsxCopySqlFromPreparedWorkbook({
  csvPath,
  parquetPath,
  columns,
}: Readonly<{
  csvPath: string;
  parquetPath: string;
  columns: readonly DuckDbColumnSchema[];
}>): string {
  const entries = columns.map(({ column_name, column_type }) => {
    if (!ALLOWED_TYPES.has(column_type)) {
      throw new Error("Unsupported workbook column type");
    }
    return `'${escapeSqlSingleQuotedLiteral(column_name)}':'${column_type}'`;
  });
  return `COPY (SELECT * FROM read_csv('${escapeSqlSingleQuotedLiteral(csvPath)}',
    columns={${entries.join(",")}}, auto_detect=false, header=false, skip=0,
    delim=',', quote='"', escape='"', new_line='\\n', nullstr='',
    allow_quoted_nulls=false, ignore_errors=false, parallel=false))
    TO '${escapeSqlSingleQuotedLiteral(parquetPath)}' (FORMAT PARQUET, COMPRESSION ZSTD)`;
}

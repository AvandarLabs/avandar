import { DuckDbDataTypes } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { DuckDbSniffCsvRow } from "@/clients/DuckDbClient/csvParse/csvParse.types";

/** Duck db data type from string available to CSV parse callers. */
export function duckDbDataTypeFromString(typeString: string): DuckDbDataType {
  const normalizedType = typeString.toUpperCase() as DuckDbDataType;
  const isKnownType = DuckDbDataTypes.includes(normalizedType);
  if (isKnownType) {
    return normalizedType;
  }

  return "VARCHAR";
}

/** Columns from sniff row available to CSV parse callers. */
export function columnsFromSniffRow(
  columns: DuckDbSniffCsvRow["Columns"],
): Array<readonly [string, DuckDbDataType]> {
  return columns.map((column) => {
    return [column.name, duckDbDataTypeFromString(column.type)] as const;
  });
}

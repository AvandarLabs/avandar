import { propEq } from "@avandar/utils";
import { useMemo } from "react";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UnknownDataFrame } from "@avandar/utils";

/** Extracts unique non-empty slice labels for the selected name column. */
export function useSliceNames(
  data: UnknownDataFrame,
  nameKey: QueryColumn.Id | undefined,
  fields: readonly QueryResult.ColumnWithId[],
): string[] {
  return useMemo(() => {
    if (!nameKey) {
      return [];
    }
    const nameColumnName = fields.find(propEq("id", nameKey))?.name ?? "";
    const seen = new Set<string>();
    data.forEach((row) => {
      const name = String(row[nameColumnName] ?? "");
      if (name) {
        seen.add(name);
      }
    });
    return Array.from(seen);
  }, [data, nameKey, fields]);
}

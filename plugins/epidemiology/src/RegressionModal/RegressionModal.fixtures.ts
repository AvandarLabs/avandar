import type { AvandarApi, QueryHandle } from "@avandar/plugin-sdk";

/** A column a fetched result exposes to the regression picker. */
export type Column = AvandarApi["context"]["columns"][number];

/** The query handle the modal fetches rows for. */
export const QUERY_HANDLE = "query-handle-1" as QueryHandle;
/** Three numeric columns and a text column, the default picker set. */
export const THREE_NUMERIC_COLUMNS: readonly Column[] = [
  { name: "age", dataType: "bigint" },
  { name: "weight", dataType: "double" },
  { name: "height", dataType: "double" },
  { name: "city", dataType: "varchar" },
];
/** Rows that lie exactly on the line weight = 2 * age + 1. */
export const EXACT_LINE_ROWS = [1, 2, 3, 4, 5].map((age) => {
  return { age, weight: 2 * age + 1 };
});

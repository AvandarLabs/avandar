import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

/**
 * The columns one dataset must hold for a query: a list of column names, or
 * `"all"` when the query may read columns no name in it reveals. Returned by
 * `getNeededColumnsFromQuery` so a projected load fetches only these columns.
 */
export type ColumnSet = readonly string[] | "all";

/** One `ColumnSet` per dataset id, keyed by that id. */
export type ColumnSetByDatasetId = Record<string, ColumnSet>;

/** A token stream and a position in it, for helpers that inspect one token. */
export type TokenAtIndex = { tokens: readonly SqlToken[]; index: number };

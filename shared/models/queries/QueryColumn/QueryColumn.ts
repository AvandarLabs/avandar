/* oxlint-disable typescript/no-namespace, import/export */
import type {
  QueryColumnId,
  QueryColumnRead,
} from "$/models/queries/QueryColumn/QueryColumn.types.ts";

export { QueryColumnModule as QueryColumn } from "$/models/queries/QueryColumn/QueryColumnModule.ts";

/** Query column available to query column callers. */
export namespace QueryColumn {
  /** Public type for t. */
  export type T = QueryColumnRead;
  /** Public type for ID. */
  export type Id = QueryColumnId;
}

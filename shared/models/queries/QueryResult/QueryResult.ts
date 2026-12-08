import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type {
  QueryResultColumn,
  QueryResultId,
  QueryResultPage,
  QueryResult as QueryResultT,
} from "$/models/queries/QueryResult/QueryResult.types.ts";
/* oxlint-disable typescript/no-namespace, import/export */
import type { UnknownObject } from "@avandar/utils";

export { QueryResultModule as QueryResult } from "$/models/queries/QueryResult/QueryResultModule.ts";

/** Query result available to query result callers. */
export namespace QueryResult {
  /** Public type for t. */
  export type T<TRow extends UnknownObject = UnknownObject> =
    QueryResultT<TRow>;
  /** Public type for ID. */
  export type Id = QueryResultId;
  /** Public type for column. */
  export type Column = QueryResultColumn;
  /** A result column paired with the column ID its owning query assigned. */
  export type ColumnWithId = QueryResultColumn & { id: QueryColumn.Id };
  /** Public type for page. */
  export type Page<TRow extends UnknownObject = UnknownObject> =
    QueryResultPage<TRow>;
}

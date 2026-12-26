/* oxlint-disable typescript/no-namespace */
import type {
  QueryDataSourceId,
  QueryDataSource as QueryDataSourceRead,
  QueryDataSourceTypedId,
} from "$/models/queries/QueryDataSource/QueryDataSource.types.ts";

/** Types describing data sources accepted by structured queries. */
export namespace QueryDataSource {
  /** Public type for t. */
  export type T = QueryDataSourceRead;
  /** Public type for ID. */
  export type Id = QueryDataSourceId;
  /** Public type for typed ID. */
  export type TypedId = QueryDataSourceTypedId;
}

/* oxlint-disable typescript/no-namespace, import/export */
import type {
  DuckDbQueryAggregationTypeT,
  QueryAggregationTypeT,
} from "$/models/queries/QueryAggregationType/QueryAggregationType.types.ts";

export { DuckDbQueryAggregations as DuckDbQueryAggregations } from "$/models/queries/QueryAggregationType/QueryAggregationTypeModule.ts";
export { QueryAggregationTypeModule as QueryAggregationType } from "$/models/queries/QueryAggregationType/QueryAggregationTypeModule.ts";

/** Query aggregation type available to query aggregation type callers. */
export namespace QueryAggregationType {
  /** Public type for t. */
  export type T = QueryAggregationTypeT;
  /** Public type for duck db query aggregation type. */
  export type DuckDbQueryAggregationType = DuckDbQueryAggregationTypeT;
}

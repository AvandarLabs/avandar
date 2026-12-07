/* oxlint-disable typescript/no-namespace, import/export */
import type {
  QueryFilterGroup,
  QueryFilterRule,
} from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import type { QueryFilterOperator } from "$/models/queries/StructuredQuery/QueryFilterOperator/QueryFilterOperator.ts";
import type {
  OrderByDirection as OrderByDirectionType,
  PartialStructuredQuery,
  StructuredQueryRead,
} from "$/models/queries/StructuredQuery/StructuredQuery.types.ts";

export { StructuredQueryModule as StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQueryModule.ts";

/** Structured query available to structured query callers. */
export namespace StructuredQuery {
  /** Public type for t. */
  export type T = StructuredQueryRead;
  /** Public type for partial. */
  export type Partial = PartialStructuredQuery;
  /** Public type for order by direction. */
  export type OrderByDirection = OrderByDirectionType;
  /** Public type for filter group. */
  export type FilterGroup = QueryFilterGroup;
  /** Public type for filter rule. */
  export type FilterRule = QueryFilterRule;
  /** Public type for filter operator. */
  export type FilterOperator = QueryFilterOperator;
}

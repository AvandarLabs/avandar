/** Shared types for DuckDB distinct-value and cardinality queries. */

/** One distinct column value and the number of matching rows. */
export type ColumnDistinctValue = {
  value: string;
  count: number;
};

/** Paginated distinct values plus total distinct count for one column. */
export type ColumnDistinctValuesResult = {
  values: readonly ColumnDistinctValue[];
  totalDistinctCount: number;

  /** Non-blank rows across every value, not only the returned ones. */
  totalRowCount: number;
  hasMore: boolean;
};

/** Relation and column identifier targeted by a distinct-values query. */
export type ColumnDistinctValuesRelation =
  | { type: "table"; tableName: string; columnName: string }
  | { type: "subquery"; sourceSql: string; columnName: string };

/** Relation targeted by a multi-column cardinality query. */
export type ColumnCardinalityRelation =
  | { type: "table"; tableName: string }
  | { type: "subquery"; sourceSql: string };

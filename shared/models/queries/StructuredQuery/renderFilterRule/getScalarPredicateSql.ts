import { prop, propEq } from "@avandar/utils";
import { QueryFilterOperator } from "$/models/queries/StructuredQuery/QueryFilterOperator/QueryFilterOperator.ts";
import type { FilterPredicateParts } from "$/models/queries/StructuredQuery/renderFilterRule/renderFilterRule.types.ts";

/**
 * The scalar-arity operators, which all bind exactly one value. Derived from
 * the catalog rather than listed, so an operator's arity is declared in exactly
 * one place.
 */
export type ScalarFilterOperator = Extract<
  (typeof QueryFilterOperator.SPECS)[number],
  { arity: "scalar" }
>["operator"];

const _SCALAR_OPERATORS: ReadonlySet<string> = new Set(
  QueryFilterOperator.SPECS.filter(propEq("arity", "scalar")).map(
    prop("operator"),
  ),
);

const _SCALAR_PREDICATE_BUILDERS: Record<
  ScalarFilterOperator,
  (parts: FilterPredicateParts) => string
> = {
  "=": ({ leftSide, placeholder }) => {
    return `${leftSide} = ${placeholder}`;
  },
  "!=": ({ leftSide, placeholder }) => {
    return `${leftSide} <> ${placeholder}`;
  },
  ">": ({ leftSide, placeholder }) => {
    return `${leftSide} > ${placeholder}`;
  },
  ">=": ({ leftSide, placeholder }) => {
    return `${leftSide} >= ${placeholder}`;
  },
  "<": ({ leftSide, placeholder }) => {
    return `${leftSide} < ${placeholder}`;
  },
  "<=": ({ leftSide, placeholder }) => {
    return `${leftSide} <= ${placeholder}`;
  },
  contains: ({ leftSide, placeholder }) => {
    return `contains(${leftSide}, ${placeholder})`;
  },
  not_contains: ({ leftSide, placeholder }) => {
    return `NOT contains(${leftSide}, ${placeholder})`;
  },
  starts_with: ({ leftSide, placeholder }) => {
    return `starts_with(${leftSide}, ${placeholder})`;
  },
  not_starts_with: ({ leftSide, placeholder }) => {
    return `NOT starts_with(${leftSide}, ${placeholder})`;
  },
  ends_with: ({ leftSide, placeholder }) => {
    return `ends_with(${leftSide}, ${placeholder})`;
  },
  not_ends_with: ({ leftSide, placeholder }) => {
    return `NOT ends_with(${leftSide}, ${placeholder})`;
  },
  matches_regex: ({ column }) => {
    return `regexp_matches(${column}, ?)`;
  },
  not_matches_regex: ({ column }) => {
    return `NOT regexp_matches(${column}, ?)`;
  },
  like: ({ column }) => {
    return `${column} LIKE ?`;
  },
  not_like: ({ column }) => {
    return `${column} NOT LIKE ?`;
  },
};

/** True when the operator binds exactly one value. */
export function isScalarFilterOperator(
  operator: QueryFilterOperator,
): operator is ScalarFilterOperator {
  return _SCALAR_OPERATORS.has(operator);
}

/**
 * The SQL for a one-value predicate, with the single bind placeholder already
 * in place.
 *
 * Text matching uses DuckDB's `contains` / `starts_with` / `ends_with`
 * functions rather than `LIKE` patterns. That makes a `%` in the user's value a
 * literal character (no escaping to get wrong) and keeps every predicate in a
 * shape `node-sql-parser` can read back, which the round-trip test enforces.
 *
 * Regex and the legacy `like` operators compare against the unfolded column:
 * their pattern carries its own case semantics, so folding it would change what
 * the pattern means.
 */
export function getScalarPredicateSql(
  options: Readonly<{
    operator: ScalarFilterOperator;
    parts: FilterPredicateParts;
  }>,
): string {
  return _SCALAR_PREDICATE_BUILDERS[options.operator](options.parts);
}

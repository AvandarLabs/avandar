import { isDefined } from "@avandar/utils";
import {
  buildTrimmedTextSql,
  escapeLikePattern,
  quoteSqlIdentifier,
  quoteSqlLiteral,
} from "@avandar/utils/sql";
import { z } from "zod";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types.ts";

/**
 * Whole numbers that a `DOUBLE` cannot tell apart past 2^53. Their text is
 * exact, so the text match alone finds them.
 */
const WIDE_INTEGER_TYPES = ["BIGINT", "UBIGINT", "HUGEINT", "UHUGEINT"];

/** Column types whose values are not also matched by what they mean. */
const EXACT_TEXT_TYPES = ["VARCHAR", ...WIDE_INTEGER_TYPES]
  .map(quoteSqlLiteral)
  .join(", ");

/** A `DECIMAL` of more digits than a `DOUBLE` holds, as `typeof` names it. */
const WIDE_DECIMAL_PATTERN = String.raw`^DECIMAL\((1[6-9]|[23][0-9]),`;

/**
 * Chosen values are text. A column of numbers or times also matches the value
 * it means, so "12" finds 12.0 and "2020-12-01" finds that day's midnight. Text
 * columns match exactly, so "12" never finds "012". Never fails on a value that
 * does not fit the column.
 */
function _makeInCondition(
  options: Readonly<{ column: string; values: readonly string[] }>,
): string {
  const { column, values } = options;
  if (values.length === 0) {
    return "FALSE";
  }
  const text = buildTrimmedTextSql(`CAST(${column} AS VARCHAR)`);
  const castTo = (type: "DOUBLE" | "TIMESTAMP"): string => {
    const literals = values.map((value) => {
      return `TRY_CAST(${quoteSqlLiteral(value)} AS ${type})`;
    });
    return `TRY_CAST(${text} AS ${type}) IN (${literals.join(", ")})`;
  };
  const exact = `${text} IN (${values.map(quoteSqlLiteral).join(", ")})`;
  const isByMeaning = [
    `typeof(${column}) NOT IN (${EXACT_TEXT_TYPES})`,
    `NOT regexp_matches(typeof(${column}), ${quoteSqlLiteral(WIDE_DECIMAL_PATTERN)})`,
    `(${castTo("DOUBLE")} OR ${castTo("TIMESTAMP")})`,
  ].join(" AND ");
  return `(${exact} OR (${isByMeaning}))`;
}

/** The bound when it is a real ISO date, such as "2020-02-29". */
function _toDateBound(bound: string | undefined): string | undefined {
  return z.iso.date().safeParse(bound).data;
}

/**
 * The condition for the rows a test keeps. A test that narrows keeps no `NULL`,
 * and a range bound that is not a real date is left out, so a range with none
 * keeps every row. Blank stored values never get here: `FilterChoices` drops
 * them.
 */
export function makeFilterCondition(
  options: Readonly<{ columnName: string; test: FilterTest }>,
): string {
  const column = quoteSqlIdentifier(options.columnName);
  const { test } = options;
  if ("in" in test) {
    return _makeInCondition({ column, values: test.in });
  }
  if ("contains" in test) {
    const pattern = quoteSqlLiteral(
      `%${escapeLikePattern(test.contains.trim())}%`,
    );
    return `CAST(${column} AS VARCHAR) ILIKE ${pattern} ESCAPE '\\'`;
  }
  const value = `TRY_CAST(${column} AS TIMESTAMP)`;
  const from = _toDateBound(test.from);
  const to = _toDateBound(test.to);
  const bounds = [
    from === undefined
      ? undefined
      : `${value} >= CAST(${quoteSqlLiteral(from)} AS TIMESTAMP)`,
    to === undefined
      ? undefined
      : `${value} < CAST(${quoteSqlLiteral(to)} AS TIMESTAMP) + INTERVAL 1 DAY`,
  ].filter(isDefined);
  return bounds.length > 0 ? bounds.join(" AND ") : "TRUE";
}

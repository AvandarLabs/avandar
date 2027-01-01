/**
 * Token helpers shared by the single-dataset and multi-dataset column
 * readers of `getNeededColumnsFromQuery`: `_collectSingleDatasetColumns` and
 * `collectMultiDatasetColumns`. They decide which identifiers can name a
 * column and how a name that matches a select-list alias is read.
 */

import { isDefined } from "@avandar/utils";
import {
  getKeywordIndex,
  isKeywordToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type {
  ColumnSet,
  TokenAtIndex,
} from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery.types";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

const SKIP_KEYWORDS = new Set([
  "ALL",
  "AND",
  "AS",
  "ASC",
  "BETWEEN",
  "BY",
  "CASE",
  "CAST",
  "CROSS",
  "DESC",
  "DISTINCT",
  "ELSE",
  "END",
  "EXCEPT",
  "EXISTS",
  "FALSE",
  "FROM",
  "FULL",
  "GROUP",
  "HAVING",
  "ILIKE",
  "IN",
  "INNER",
  "INTERSECT",
  "IS",
  "JOIN",
  "LEFT",
  "LIKE",
  "LIMIT",
  "NATURAL",
  "NOT",
  "NULL",
  "OFFSET",
  "ON",
  "OR",
  "ORDER",
  "OUTER",
  "RIGHT",
  "SELECT",
  "THEN",
  "TRUE",
  "UNION",
  "USING",
  "WHEN",
  "WHERE",
  "WITH",
]);

/** True when the two tokens ending at `index` spell the `::` cast operator. */
function _isCastOperatorEnd(options: Readonly<TokenAtIndex>): boolean {
  const { tokens, index } = options;
  return tokens[index]?.value === ":" && tokens[index - 1]?.value === ":";
}

/**
 * True when the identifier at `index` names a cast's target type.
 *
 * A type name sits exactly where a column sits: an unquoted identifier that is
 * neither a function call nor an alias. Collecting one asks the projection for
 * a column the Parquet has no chance of holding, and a projection that names a
 * missing column fails the whole query with a binder error rather than merely
 * widening the fetch, so this has to be read rather than guessed at.
 */
function _isCastTypeName(options: Readonly<TokenAtIndex>): boolean {
  const { tokens, index } = options;
  // A multi-word type such as `DOUBLE PRECISION` puts several identifiers
  // after the operator, so the operator sits before the last token that is
  // not a bare identifier. Stopping at a keyword is what keeps the alias in
  // `"cases"::DOUBLE AS total` from reading as another word of the type.
  const operatorEndIndex = tokens.slice(0, index).findLastIndex((token) => {
    return (
      token.kind !== "identifier" ||
      isKeywordToken({ token, keywords: SKIP_KEYWORDS })
    );
  });
  return _isCastOperatorEnd({ tokens, index: operatorEndIndex });
}

/** Folds ASCII uppercase letters to lowercase. */
function _foldAsciiLower(value: string): string {
  return value.replace(/[A-Z]/g, (ch) => {
    return ch.toLowerCase();
  });
}

/** Names introduced by `AS` in this statement, which no relation carries. */
export function getAliasNamesFromTokens(
  tokens: readonly SqlToken[],
): ReadonlySet<string> {
  return new Set(
    tokens.flatMap((token, index) => {
      return token.kind === "identifier" &&
        isKeywordToken({ token: tokens[index - 1], keywords: "AS" })
        ? [_foldAsciiLower(token.value)]
        : [];
    }),
  );
}

/** Index of one of the statement's own keywords, ignoring subqueries. */
export function getTopLevelKeywordIndexFromTokens(
  options: Readonly<{ tokens: readonly SqlToken[]; keyword: string }>,
): number | undefined {
  const { tokens, keyword } = options;
  return getKeywordIndex({
    depth: 0,
    endIndex: tokens.length,
    keyword,
    startIndex: 0,
    tokens,
  });
}

/**
 * The index after which a bare name might resolve to a select-list alias.
 *
 * Before `GROUP BY` there is nowhere an alias is in scope: the select list,
 * `FROM`, `JOIN ... ON` and `WHERE` are all evaluated before the select list
 * is projected, so a name in any of them is a real column even when an alias
 * of the same name exists.
 */
export function getAliasScopeIndexFromTokens(
  tokens: readonly SqlToken[],
): number | undefined {
  const candidates = [
    getTopLevelKeywordIndexFromTokens({ tokens, keyword: "GROUP" }),
    getTopLevelKeywordIndexFromTokens({ tokens, keyword: "HAVING" }),
    getTopLevelKeywordIndexFromTokens({ tokens, keyword: "ORDER" }),
  ].filter(isDefined);
  return candidates.length === 0 ? undefined : Math.min(...candidates);
}

/**
 * True when the token at `index` cannot name a column: it is not an
 * identifier, or it is a keyword, a function name, a cast's type name, or an
 * alias being introduced. Both column readers skip these tokens.
 */
export function shouldSkipIdentifier(
  options: Readonly<{ tokens: readonly SqlToken[]; index: number }>,
): boolean {
  const { tokens, index } = options;
  const token = tokens[index];
  if (token?.kind !== "identifier") {
    return true;
  }
  if (isKeywordToken({ token, keywords: SKIP_KEYWORDS })) {
    return true;
  }
  if (tokens[index + 1]?.value === "(") {
    return true;
  }
  if (_isCastTypeName({ tokens, index })) {
    return true;
  }
  return isKeywordToken({ token: tokens[index - 1], keywords: "AS" });
}

/**
 * The column set an occurrence of an alias name contributes.
 *
 * Three regions, because a name that matches an alias is not always the alias.
 * Before `GROUP BY` no alias is in scope, so the name is a real column and is
 * collected as one: that is what keeps `SUM("cases") AS "cases"` projecting
 * `cases`. From `ORDER BY` on, every dialect resolves the name against the
 * select list, so it is the alias and contributes nothing. Between the two the
 * name could be either, and the token stream cannot say which. Widening costs
 * bytes; picking wrong costs the whole query, so that middle case fails wide.
 */
export function getColumnSetFromAliasReference(
  options: Readonly<{
    aliasScopeIndex: number | undefined;
    columnName: string;
    index: number;
    orderByIndex: number | undefined;
  }>,
): ColumnSet {
  const { aliasScopeIndex, columnName, index, orderByIndex } = options;
  return orderByIndex !== undefined && index > orderByIndex
    ? []
    : aliasScopeIndex !== undefined && index > aliasScopeIndex
      ? "all"
      : [columnName];
}

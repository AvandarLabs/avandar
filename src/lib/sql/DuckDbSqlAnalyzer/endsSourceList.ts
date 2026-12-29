import { getStatementStartIndexes } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlStatements";
import {
  getClosingParenthesisIndex,
  isKeywordToken,
  isPrecededByDoubleColon,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

/**
 * Words that end a `FROM` list. `ON` is not one, because a comma after a join
 * condition starts the next table: `FROM a JOIN b ON true, c`. The `ON` of a
 * pivot is covered by the `PIVOT` words, and the `ON` of an upsert by
 * `endsSourceList`.
 */
const SOURCE_LIST_END_KEYWORDS = new Set([
  "GROUP",
  "HAVING",
  "LIMIT",
  "ORDER",
  "PIVOT",
  "PIVOT_LONGER",
  "PIVOT_WIDER",
  "QUALIFY",
  "UNION",
  "UNPIVOT",
  "WHERE",
  "WINDOW",
]);

/** Inputs for {@link endsSourceList}. */
export type EndsSourceListOptions = {
  depth: number;
  index: number;
  insertStatementStartIndexes: ReadonlySet<number>;
  mergeStatementStartIndexes: ReadonlySet<number>;
  tokens: readonly SqlToken[];
};

function _isInStatementSet(
  options: Readonly<{
    index: number;
    statementStartIndexes: ReadonlySet<number>;
    tokens: readonly SqlToken[];
  }>,
): boolean {
  const statementStartIndex = getStatementStartIndexes(options.tokens).findLast(
    (startIndex) => {
      return startIndex <= options.index;
    },
  );
  return (
    statementStartIndex !== undefined &&
    options.statementStartIndexes.has(statementStartIndex)
  );
}

/**
 * Returns whether `ON` at `index` starts a top-level `INSERT ... ON CONFLICT`
 * clause rather than a join predicate such as `JOIN t ON conflict = 1`.
 */
function _isInsertOnConflictClause(
  options: Readonly<{
    depth: number;
    tokens: readonly SqlToken[];
    index: number;
    insertStatementStartIndexes: ReadonlySet<number>;
  }>,
): boolean {
  const { depth, index, insertStatementStartIndexes, tokens } = options;
  if (
    depth !== 0 ||
    !isKeywordToken({ token: tokens[index + 1], keywords: "CONFLICT" }) ||
    !_isInStatementSet({
      index,
      statementStartIndexes: insertStatementStartIndexes,
      tokens,
    })
  ) {
    return false;
  }
  const afterConflictToken = tokens[index + 2];
  if (isKeywordToken({ token: afterConflictToken, keywords: "DO" })) {
    return true;
  }
  if (!isSymbolToken({ token: afterConflictToken, value: "(" })) {
    return false;
  }
  const closingIndex = getClosingParenthesisIndex({
    tokens,
    openingIndex: index + 2,
  });
  return (
    closingIndex !== undefined &&
    isKeywordToken({
      token: tokens[closingIndex + 1],
      keywords: new Set(["DO", "WHERE"]),
    })
  );
}

/**
 * Returns whether `WHEN` at `index` starts a top-level `MERGE` action clause
 * (`WHEN [NOT] MATCHED`) rather than a `CASE WHEN` expression or a subquery.
 */
function _isMergeWhenClause(
  options: Readonly<{
    depth: number;
    index: number;
    mergeStatementStartIndexes: ReadonlySet<number>;
    tokens: readonly SqlToken[];
  }>,
): boolean {
  const { depth, index, mergeStatementStartIndexes, tokens } = options;
  const isMatchedClause =
    isKeywordToken({ token: tokens[index + 1], keywords: "MATCHED" }) ||
    (isKeywordToken({ token: tokens[index + 1], keywords: "NOT" }) &&
      isKeywordToken({ token: tokens[index + 2], keywords: "MATCHED" }));
  return (
    depth === 0 &&
    isMatchedClause &&
    _isInStatementSet({
      index,
      statementStartIndexes: mergeStatementStartIndexes,
      tokens,
    })
  );
}

/**
 * Reports whether the token at `index` ends the `FROM` list it sits in.
 *
 * Used by `getCommaSourceIndexes` to stop tracking comma-joined tables once a
 * clause boundary starts. `ON CONFLICT` ends a top-level `INSERT` source list,
 * `WHEN [NOT] MATCHED` ends a top-level `MERGE` source list, and tokens after
 * `.`, `::`, or `AS` stay inside expressions.
 */
export function endsSourceList(
  options: Readonly<EndsSourceListOptions>,
): boolean {
  const {
    depth,
    index,
    insertStatementStartIndexes,
    mergeStatementStartIndexes,
    tokens,
  } = options;
  if (
    isSymbolToken({ token: tokens[index - 1], value: "." }) ||
    isPrecededByDoubleColon({ tokens, index }) ||
    isKeywordToken({ token: tokens[index - 1], keywords: "AS" })
  ) {
    return false;
  }
  const token = tokens[index];
  if (isKeywordToken({ token, keywords: SOURCE_LIST_END_KEYWORDS })) {
    return true;
  }
  if (isKeywordToken({ token, keywords: "ON" })) {
    return _isInsertOnConflictClause({
      depth,
      tokens,
      index,
      insertStatementStartIndexes,
    });
  }
  return (
    isKeywordToken({ token, keywords: "WHEN" }) &&
    _isMergeWhenClause({ depth, index, mergeStatementStartIndexes, tokens })
  );
}

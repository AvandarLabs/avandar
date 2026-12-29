import {
  getCopyDirectionKeywordIndexes,
  getCopyRelationSourceIndexes,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlCopyStatements";
import { getDmlUsingKeywordIndexes } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlMutations";
import {
  getStatementStartIndexes,
  getStatementVerbIndex,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlStatements";
import {
  getClosingParenthesisIndex,
  getParenthesisDepths,
  isKeywordToken,
  isPrecededByDoubleColon,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

/**
 * Words that, right before `TABLE`, make it part of a statement's own syntax
 * (`CREATE TABLE`, `DROP TABLE`) rather than the start of a `TABLE name` query.
 */
const TABLE_DECLARATION_KEYWORDS = new Set([
  "ALTER",
  "CREATE",
  "DROP",
  "FOREIGN",
  "GLOBAL",
  "LOCAL",
  "LOCK",
  "ON",
  "REPLACE",
  "RETURNS",
  "TEMP",
  "TEMPORARY",
  "TRUNCATE",
  "UNLOGGED",
  "VIRTUAL",
]);

/**
 * Words that can come right before a query that starts with `SHOW`: the end of
 * the previous statement, an opening parenthesis, or `AS` and `EXPLAIN`.
 */
const QUERY_START_KEYWORDS = new Set(["AS", "ANALYZE", "EXPLAIN"]);

/**
 * Scalar functions whose SQL-standard syntax puts a `FROM` between their
 * arguments, as in `EXTRACT(year FROM "date")`. That `FROM` is followed by an
 * expression, never a relation.
 */
const FROM_ARGUMENT_FUNCTIONS = new Set([
  "EXTRACT",
  "OVERLAY",
  "SUBSTRING",
  "TRIM",
]);

/**
 * Words that end a `FROM` list. `ON` is not one, because a comma after a join
 * condition starts the next table: `FROM a JOIN b ON true, c`. The `ON` of a
 * pivot is covered by the `PIVOT` words, and the `ON` of an upsert by
 * `_endsSourceList`.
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

/**
 * Indexes of `FROM` tokens that separate the arguments of a scalar function
 * such as `EXTRACT`, rather than introducing a relation.
 */
function _getFunctionArgumentFromIndexes(
  tokens: readonly SqlToken[],
): Set<number> {
  const openingIndexes: number[] = [];
  const fromIndexes = new Set<number>();
  tokens.forEach((token, index) => {
    if (isSymbolToken({ token, value: "(" })) {
      openingIndexes.push(index);
    } else if (isSymbolToken({ token, value: ")" })) {
      openingIndexes.pop();
    } else if (isKeywordToken({ token, keywords: "FROM" })) {
      const openingIndex = openingIndexes.at(-1);
      const functionToken =
        openingIndex === undefined ? undefined : tokens[openingIndex - 1];
      if (
        isKeywordToken({
          token: functionToken,
          keywords: FROM_ARGUMENT_FUNCTIONS,
        })
      ) {
        fromIndexes.add(index);
      }
    }
  });
  return fromIndexes;
}

/**
 * Returns whether the token at `index` introduces a relation.
 *
 * `TABLE` and `SHOW` are also ordinary words, so they count only where a query
 * can start.
 */
function _isSourceKeywordIndex(
  options: Readonly<{
    tokens: readonly SqlToken[];
    index: number;
    sourceKeywords: ReadonlySet<string>;
  }>,
): boolean {
  const { index, sourceKeywords, tokens } = options;
  const token = tokens[index];
  const previousToken = tokens[index - 1];
  if (isKeywordToken({ token, keywords: "TABLE" })) {
    return !isKeywordToken({
      token: previousToken,
      keywords: TABLE_DECLARATION_KEYWORDS,
    });
  }
  if (isKeywordToken({ token, keywords: "SHOW" })) {
    return (
      previousToken === undefined ||
      isSymbolToken({ token: previousToken, value: ";" }) ||
      isSymbolToken({ token: previousToken, value: "(" }) ||
      isKeywordToken({ token: previousToken, keywords: QUERY_START_KEYWORDS })
    );
  }
  return isKeywordToken({ token, keywords: sourceKeywords });
}

/**
 * Returns whether `ON` at `index` starts an `INSERT ... ON CONFLICT` clause
 * rather than a join predicate such as `JOIN t ON conflict = 1`.
 */
function _isInsertOnConflictClause(
  options: Readonly<{
    tokens: readonly SqlToken[];
    index: number;
    insertStatementStartIndexes: ReadonlySet<number>;
  }>,
): boolean {
  const { index, insertStatementStartIndexes, tokens } = options;
  if (!isKeywordToken({ token: tokens[index + 1], keywords: "CONFLICT" })) {
    return false;
  }
  const statementStartIndex = getStatementStartIndexes(tokens).findLast(
    (startIndex) => {
      return startIndex <= index;
    },
  );
  if (
    statementStartIndex === undefined ||
    !insertStatementStartIndexes.has(statementStartIndex)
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
 * Returns whether the token at `index` ends the `FROM` list it sits in.
 *
 * `ON CONFLICT` ends an `INSERT`'s source list, and only there. `WHEN` ends a
 * `MERGE`'s, and only there: in any other statement it belongs to a `CASE`.
 * Expression-position tokens after `.`, `::`, or `AS` never end a `FROM` list.
 */
function _endsSourceList(
  options: Readonly<{
    tokens: readonly SqlToken[];
    index: number;
    insertStatementStartIndexes: ReadonlySet<number>;
    mergeStatementStartIndexes: ReadonlySet<number>;
  }>,
): boolean {
  const {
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
      tokens,
      index,
      insertStatementStartIndexes,
    });
  }
  if (!isKeywordToken({ token, keywords: "WHEN" })) {
    return false;
  }
  const statementStartIndex = getStatementStartIndexes(tokens).findLast(
    (startIndex) => {
      return startIndex <= index;
    },
  );
  return (
    statementStartIndex !== undefined &&
    mergeStatementStartIndexes.has(statementStartIndex)
  );
}

/** Returns token indexes of sources directly introduced by clause keywords. */
export function getDirectSourceIndexes(tokens: readonly SqlToken[]): number[] {
  const sourceKeywords = new Set([
    "DESCRIBE",
    "FROM",
    "JOIN",
    "PIVOT",
    "PIVOT_LONGER",
    "PIVOT_WIDER",
    "SUMMARIZE",
    "UNPIVOT",
  ]);
  const copyDirectionKeywordIndexes = getCopyDirectionKeywordIndexes(tokens);
  const functionArgumentFromIndexes = _getFunctionArgumentFromIndexes(tokens);
  const directIndexes = tokens.flatMap((_token, index) => {
    if (
      !_isSourceKeywordIndex({ tokens, index, sourceKeywords }) ||
      copyDirectionKeywordIndexes.has(index) ||
      functionArgumentFromIndexes.has(index)
    ) {
      return [];
    }
    const sourceIndex = index + 1;
    if (
      isKeywordToken({
        token: tokens[sourceIndex],
        keywords: new Set(["SELECT", "FROM"]),
      })
    ) {
      return [];
    }
    return [sourceIndex];
  });
  return [
    ...directIndexes,
    ...getDmlUsingKeywordIndexes(tokens).map((index) => {
      return index + 1;
    }),
    ...getCopyRelationSourceIndexes(tokens),
  ];
}

function _getStatementStartIndexesByVerb(
  options: Readonly<{
    tokens: readonly SqlToken[];
    statementStartIndexes: readonly number[];
    verb: string;
  }>,
): Set<number> {
  const { statementStartIndexes, tokens, verb } = options;
  return new Set(
    statementStartIndexes.filter((statementStartIndex) => {
      const verbIndex = getStatementVerbIndex({ tokens, statementStartIndex });
      return (
        verbIndex !== undefined &&
        isKeywordToken({ token: tokens[verbIndex], keywords: verb })
      );
    }),
  );
}

function _getSourceClauseIndexes(
  options: Readonly<{
    tokens: readonly SqlToken[];
    functionArgumentFromIndexes: ReadonlySet<number>;
  }>,
): Set<number> {
  return new Set([
    ...options.tokens.flatMap((token, index) => {
      return isKeywordToken({ token, keywords: "FROM" }) &&
        !options.functionArgumentFromIndexes.has(index)
        ? [index]
        : [];
    }),
    ...getDmlUsingKeywordIndexes(options.tokens),
  ]);
}

/** Returns token indexes of sources introduced after commas in FROM lists. */
export function getCommaSourceIndexes(tokens: readonly SqlToken[]): number[] {
  const activeFromDepths = new Set<number>();
  const depths = getParenthesisDepths(tokens);
  const functionArgumentFromIndexes = _getFunctionArgumentFromIndexes(tokens);
  const statementStartIndexes = getStatementStartIndexes(tokens);
  const insertStatementStartIndexes = _getStatementStartIndexesByVerb({
    tokens,
    statementStartIndexes,
    verb: "INSERT",
  });
  const mergeStatementStartIndexes = _getStatementStartIndexesByVerb({
    tokens,
    statementStartIndexes,
    verb: "MERGE",
  });
  const sourceClauseIndexes = _getSourceClauseIndexes({
    tokens,
    functionArgumentFromIndexes,
  });
  return tokens.flatMap((token, index) => {
    const depth = depths[index] ?? 0;
    if (sourceClauseIndexes.has(index)) {
      activeFromDepths.add(depth);
      return [];
    }
    if (
      _endsSourceList({
        tokens,
        index,
        insertStatementStartIndexes,
        mergeStatementStartIndexes,
      })
    ) {
      activeFromDepths.delete(depth);
      return [];
    }
    if (isSymbolToken({ token, value: ")" })) {
      activeFromDepths.delete(depth + 1);
      return [];
    }
    return isSymbolToken({ token, value: "," }) && activeFromDepths.has(depth)
      ? [index + 1]
      : [];
  });
}

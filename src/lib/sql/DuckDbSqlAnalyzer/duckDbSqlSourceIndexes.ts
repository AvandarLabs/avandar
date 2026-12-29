import {
  getCopyDirectionKeywordIndexes,
  getCopyRelationSourceIndexes,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlCopyStatements";
import { getDmlUsingKeywordIndexes } from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlMutations";
import {
  getExplainTargetIndex,
  getStatementStartIndexes,
  getStatementVerbIndex,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlStatements";
import {
  getParenthesisDepths,
  isKeywordToken,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import { endsSourceList } from "@/lib/sql/DuckDbSqlAnalyzer/endsSourceList";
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
 * Keywords that can sit directly before a query starting with `SHOW` or `DESC`.
 * Statement boundaries, `(`, and `EXPLAIN (...)` targets are checked directly
 * in `_isSourceKeywordIndex`.
 */
const QUERY_START_KEYWORDS = new Set(["AS", "ANALYZE", "EXPLAIN"]);

/** Query-start-only keywords that introduce a catalog-introspection target. */
const QUERY_START_SOURCE_KEYWORDS = new Set(["DESC", "SHOW"]);

/** Keywords that unconditionally introduce a direct relation source. */
const DIRECT_SOURCE_KEYWORDS = new Set([
  "DESCRIBE",
  "FROM",
  "JOIN",
  "PIVOT",
  "PIVOT_LONGER",
  "PIVOT_WIDER",
  "SUMMARIZE",
  "UNPIVOT",
]);

/**
 * Catalog-introspection commands whose direct target must never be suppressed
 * by an in-scope CTE alias (DuckDB treats names like `TABLES` or `"tables"`
 * as catalog keywords even when a CTE shares that name).
 */
const CATALOG_INTROSPECTION_KEYWORDS = new Set([
  "DESC",
  "DESCRIBE",
  "SHOW",
  "SUMMARIZE",
]);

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

/** Returns token indexes of statements wrapped by top-level `EXPLAIN`. */
function _getExplainTargetIndexes(tokens: readonly SqlToken[]): Set<number> {
  return new Set(
    getStatementStartIndexes(tokens).flatMap((statementStartIndex) => {
      const targetIndex = getExplainTargetIndex({
        tokens,
        statementStartIndex,
      });
      return targetIndex === undefined ? [] : [targetIndex];
    }),
  );
}

/**
 * Returns whether the token at `index` introduces a relation.
 *
 * `TABLE`, `SHOW`, and `DESC` are also ordinary words or sort modifiers, so
 * they count only where a query can start (including right after an `EXPLAIN`
 * option list, never after an arbitrary `)` such as `ORDER BY (id + 1) DESC`).
 */
function _isSourceKeywordIndex(
  options: Readonly<{
    explainTargetIndexes: ReadonlySet<number>;
    index: number;
    tokens: readonly SqlToken[];
  }>,
): boolean {
  const { explainTargetIndexes, index, tokens } = options;
  const token = tokens[index];
  const previousToken = tokens[index - 1];
  if (isKeywordToken({ token, keywords: "TABLE" })) {
    return !isKeywordToken({
      token: previousToken,
      keywords: TABLE_DECLARATION_KEYWORDS,
    });
  }
  if (isKeywordToken({ token, keywords: QUERY_START_SOURCE_KEYWORDS })) {
    return (
      previousToken === undefined ||
      isSymbolToken({ token: previousToken, value: ";" }) ||
      isSymbolToken({ token: previousToken, value: "(" }) ||
      explainTargetIndexes.has(index) ||
      isKeywordToken({ token: previousToken, keywords: QUERY_START_KEYWORDS })
    );
  }
  return isKeywordToken({ token, keywords: DIRECT_SOURCE_KEYWORDS });
}

/**
 * Returns direct source token indexes introduced by clause keywords, together
 * with the subset directly introduced by catalog-introspection commands.
 */
export function getDirectSourceIndexes(tokens: readonly SqlToken[]): {
  introspectionSourceIndexes: Set<number>;
  sourceIndexes: number[];
} {
  const copyDirectionKeywordIndexes = getCopyDirectionKeywordIndexes(tokens);
  const explainTargetIndexes = _getExplainTargetIndexes(tokens);
  const functionArgumentFromIndexes = _getFunctionArgumentFromIndexes(tokens);
  const introspectionSourceIndexes = new Set<number>();
  const directIndexes = tokens.flatMap((token, index) => {
    const sourceIndex = index + 1;
    if (
      !_isSourceKeywordIndex({ explainTargetIndexes, index, tokens }) ||
      copyDirectionKeywordIndexes.has(index) ||
      functionArgumentFromIndexes.has(index) ||
      isKeywordToken({
        token: tokens[sourceIndex],
        keywords: new Set(["SELECT", "FROM"]),
      })
    ) {
      return [];
    }
    if (isKeywordToken({ token, keywords: CATALOG_INTROSPECTION_KEYWORDS })) {
      introspectionSourceIndexes.add(sourceIndex);
    }
    return [sourceIndex];
  });
  return {
    introspectionSourceIndexes,
    sourceIndexes: [
      ...directIndexes,
      ...getDmlUsingKeywordIndexes(tokens).map((index) => {
        return index + 1;
      }),
      ...getCopyRelationSourceIndexes(tokens),
    ],
  };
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

function _getSourceClauseIndexes(tokens: readonly SqlToken[]): Set<number> {
  const functionArgumentFromIndexes = _getFunctionArgumentFromIndexes(tokens);
  return new Set([
    ...tokens.flatMap((token, index) => {
      return isKeywordToken({ token, keywords: "FROM" }) &&
        !functionArgumentFromIndexes.has(index)
        ? [index]
        : [];
    }),
    ...getDmlUsingKeywordIndexes(tokens),
  ]);
}

/** Returns token indexes of sources introduced after commas in FROM lists. */
export function getCommaSourceIndexes(tokens: readonly SqlToken[]): number[] {
  const activeFromDepths = new Set<number>();
  const depths = getParenthesisDepths(tokens);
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
  const sourceClauseIndexes = _getSourceClauseIndexes(tokens);
  return tokens.flatMap((token, index) => {
    const depth = depths[index] ?? 0;
    if (sourceClauseIndexes.has(index)) {
      activeFromDepths.add(depth);
      return [];
    }
    if (
      endsSourceList({
        depth,
        index,
        insertStatementStartIndexes,
        mergeStatementStartIndexes,
        statementStartIndexes,
        tokens,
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

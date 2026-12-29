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
      endsSourceList({
        depth,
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

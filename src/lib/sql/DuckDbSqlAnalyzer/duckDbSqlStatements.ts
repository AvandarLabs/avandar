import {
  getClosingParenthesisIndex,
  getParenthesisDepths,
  getStatementEndIndex,
  isKeywordToken,
  isSymbolToken,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

const MUTATING_KEYWORDS = new Set([
  "ALTER",
  "ATTACH",
  "CALL",
  "COPY",
  "CREATE",
  "DELETE",
  "DETACH",
  "DROP",
  "EXPORT",
  "IMPORT",
  "INSERT",
  "INSTALL",
  "LOAD",
  "MERGE",
  "RESET",
  "SET",
  "TRUNCATE",
  "UPDATE",
  "VACUUM",
]);

/**
 * Statements that change session state or run saved statements. They name no
 * relation, so the analysis cannot prove what they do. Only a statement's first
 * word is checked: `begin` and `commit` are also ordinary column names.
 */
const UNSUPPORTED_STATEMENT_KEYWORDS = new Set([
  "ABORT",
  "BEGIN",
  "CHECKPOINT",
  "COMMIT",
  "DEALLOCATE",
  "END",
  "EXECUTE",
  "FORCE",
  "PRAGMA",
  "PREPARE",
  "ROLLBACK",
  "START",
  "USE",
]);

/** The first word of a statement that only reads. */
const READ_STATEMENT_KEYWORDS = new Set([
  "DESCRIBE",
  "EXPLAIN",
  "FROM",
  "PIVOT",
  "SELECT",
  "SHOW",
  "SUMMARIZE",
  "UNPIVOT",
  "VALUES",
  "WITH",
]);

/** The first word of a statement that is a plain query. */
const PLAIN_QUERY_KEYWORDS = new Set(["FROM", "SELECT", "WITH"]);

/** Words that start a query inside parentheses. */
export const SUBQUERY_START_KEYWORDS: ReadonlySet<string> = new Set([
  "DESC",
  "DESCRIBE",
  "FROM",
  "PIVOT",
  "PIVOT_LONGER",
  "PIVOT_WIDER",
  "SELECT",
  "SHOW",
  "SUMMARIZE",
  "TABLE",
  "UNPIVOT",
  "VALUES",
  "WITH",
]);

/**
 * Returns the index of each statement's first token. A `;` that ends a
 * statement without starting another adds none.
 */
export function getStatementStartIndexes(
  tokens: readonly SqlToken[],
): number[] {
  return [
    0,
    ...tokens.flatMap((token, index) => {
      return isSymbolToken({ token, value: ";" }) ? [index + 1] : [];
    }),
  ].filter((startIndex) => {
    const startToken = tokens[startIndex];
    return (
      startToken !== undefined &&
      !isSymbolToken({ token: startToken, value: ";" })
    );
  });
}

/**
 * Returns the token index of the statement wrapped by an `EXPLAIN` at
 * `statementStartIndex`, skipping optional `ANALYZE` or a parenthesized
 * option list. Returns undefined when the statement does not start with
 * `EXPLAIN`, has a malformed option list, or has no wrapped target.
 */
export function getExplainTargetIndex(
  options: Readonly<{
    tokens: readonly SqlToken[];
    statementStartIndex: number;
  }>,
): number | undefined {
  const { statementStartIndex, tokens } = options;
  if (
    !isKeywordToken({ token: tokens[statementStartIndex], keywords: "EXPLAIN" })
  ) {
    return undefined;
  }
  const statementEndIndex = getStatementEndIndex({
    tokens,
    statementIndex: statementStartIndex,
  });
  let cursor = statementStartIndex + 1;
  if (
    cursor < statementEndIndex &&
    isKeywordToken({ token: tokens[cursor], keywords: "ANALYZE" })
  ) {
    cursor += 1;
  } else if (
    cursor < statementEndIndex &&
    isSymbolToken({ token: tokens[cursor], value: "(" }) &&
    !isSymbolToken({ token: tokens[cursor + 1], value: "(" }) &&
    !isKeywordToken({
      token: tokens[cursor + 1],
      keywords: SUBQUERY_START_KEYWORDS,
    })
  ) {
    const closingIndex = getClosingParenthesisIndex({
      tokens,
      openingIndex: cursor,
    });
    if (closingIndex === undefined || closingIndex >= statementEndIndex) {
      return undefined;
    }
    cursor = closingIndex + 1;
  }
  return cursor < statementEndIndex ? cursor : undefined;
}

/** Returns whether any statement starts with an unsupported keyword. */
export function hasUnsupportedStatement(tokens: readonly SqlToken[]): boolean {
  return getStatementStartIndexes(tokens).some((startIndex) => {
    const startToken = tokens[startIndex];
    if (
      isKeywordToken({
        token: startToken,
        keywords: UNSUPPORTED_STATEMENT_KEYWORDS,
      })
    ) {
      return true;
    }
    if (!isKeywordToken({ token: startToken, keywords: "EXPLAIN" })) {
      return false;
    }
    const explainTargetIndex = getExplainTargetIndex({
      tokens,
      statementStartIndex: startIndex,
    });
    return (
      explainTargetIndex === undefined ||
      isKeywordToken({
        token: tokens[explainTargetIndex],
        keywords: UNSUPPORTED_STATEMENT_KEYWORDS,
      })
    );
  });
}

/** Returns whether every statement starts with a keyword that only reads. */
export function hasOnlyReadStatements(tokens: readonly SqlToken[]): boolean {
  return getStatementStartIndexes(tokens).every((startIndex) => {
    return isKeywordToken({
      token: tokens[startIndex],
      keywords: READ_STATEMENT_KEYWORDS,
    });
  });
}

/**
 * Returns whether the tokens are exactly one `SELECT`, `WITH`, `FROM`, or
 * parenthesized query.
 */
export function isSinglePlainQuery(tokens: readonly SqlToken[]): boolean {
  const startIndexes = getStatementStartIndexes(tokens);
  const startToken =
    startIndexes[0] === undefined ? undefined : tokens[startIndexes[0]];
  return (
    startIndexes.length === 1 &&
    startToken !== undefined &&
    (isSymbolToken({ token: startToken, value: "(" }) ||
      isKeywordToken({ token: startToken, keywords: PLAIN_QUERY_KEYWORDS }))
  );
}

/** Returns whether any top-level statement uses a mutating keyword. */
export function hasMutation(tokens: readonly SqlToken[]): boolean {
  const depths = getParenthesisDepths(tokens);
  return tokens.some((token, index) => {
    return (
      depths[index] === 0 &&
      isKeywordToken({ token, keywords: MUTATING_KEYWORDS })
    );
  });
}

function _getIndexAfterCteColumns(
  options: Readonly<{
    tokens: readonly SqlToken[];
    aliasIndex: number;
    statementEndIndex: number;
  }>,
): number | undefined {
  const { aliasIndex, statementEndIndex, tokens } = options;
  if (!isSymbolToken({ token: tokens[aliasIndex + 1], value: "(" })) {
    return aliasIndex + 1;
  }
  const closingIndex = getClosingParenthesisIndex({
    tokens,
    openingIndex: aliasIndex + 1,
  });
  return closingIndex === undefined || closingIndex >= statementEndIndex
    ? undefined
    : closingIndex + 1;
}

function _getIndexAfterCteDeclaration(
  options: Readonly<{
    tokens: readonly SqlToken[];
    aliasIndex: number;
    statementEndIndex: number;
  }>,
): number | undefined {
  const { aliasIndex, statementEndIndex, tokens } = options;
  if (
    aliasIndex >= statementEndIndex ||
    tokens[aliasIndex]?.kind !== "identifier"
  ) {
    return undefined;
  }
  let cursor = _getIndexAfterCteColumns(options);
  if (
    cursor === undefined ||
    !isKeywordToken({ token: tokens[cursor], keywords: "AS" })
  ) {
    return undefined;
  }
  cursor += 1;
  if (isKeywordToken({ token: tokens[cursor], keywords: "NOT" })) {
    cursor += 1;
  }
  if (isKeywordToken({ token: tokens[cursor], keywords: "MATERIALIZED" })) {
    cursor += 1;
  }
  if (!isSymbolToken({ token: tokens[cursor], value: "(" })) {
    return undefined;
  }
  const bodyClosingIndex = getClosingParenthesisIndex({
    tokens,
    openingIndex: cursor,
  });
  return bodyClosingIndex === undefined ||
    bodyClosingIndex >= statementEndIndex
    ? undefined
    : bodyClosingIndex + 1;
}

function _getIndexAfterCteList(
  options: Readonly<{
    tokens: readonly SqlToken[];
    aliasIndex: number;
    statementEndIndex: number;
  }>,
): number | undefined {
  const afterBodyIndex = _getIndexAfterCteDeclaration(options);
  if (afterBodyIndex === undefined) {
    return undefined;
  }
  if (!isSymbolToken({ token: options.tokens[afterBodyIndex], value: "," })) {
    return afterBodyIndex < options.statementEndIndex
      ? afterBodyIndex
      : undefined;
  }
  return _getIndexAfterCteList({ ...options, aliasIndex: afterBodyIndex + 1 });
}

/**
 * Returns the index of a statement's real leading verb, walking past any
 * leading `WITH [RECURSIVE] ...` CTE header. Returns undefined when a `WITH`
 * header cannot be cleanly skipped.
 */
export function getStatementVerbIndex(
  options: Readonly<{
    tokens: readonly SqlToken[];
    statementStartIndex: number;
  }>,
): number | undefined {
  const { statementStartIndex, tokens } = options;
  if (
    !isKeywordToken({ token: tokens[statementStartIndex], keywords: "WITH" })
  ) {
    return statementStartIndex;
  }
  const statementEndIndex = getStatementEndIndex({
    tokens,
    statementIndex: statementStartIndex,
  });
  const firstAliasIndex =
    statementStartIndex +
    (isKeywordToken({
      token: tokens[statementStartIndex + 1],
      keywords: "RECURSIVE",
    })
      ? 2
      : 1);
  return _getIndexAfterCteList({
    tokens,
    aliasIndex: firstAliasIndex,
    statementEndIndex,
  });
}

/**
 * Resolves each mutating statement's real leading verb index and reports
 * whether any mutating statement had an unrecognized `WITH` header or a
 * non-mutating leading verb, so target analysis fails closed.
 */
export function getTopLevelMutationStatementAnalysis(
  tokens: readonly SqlToken[],
): { indexes: number[]; hasUnresolvedMutation: boolean } {
  const depths = getParenthesisDepths(tokens);
  const indexes: number[] = [];
  let hasUnresolvedMutation = false;

  getStatementStartIndexes(tokens).forEach((statementStartIndex) => {
    const statementEndIndex = getStatementEndIndex({
      tokens,
      statementIndex: statementStartIndex,
    });
    const hasMutatingToken = tokens
      .slice(statementStartIndex, statementEndIndex)
      .some((token, relativeIndex) => {
        const index = statementStartIndex + relativeIndex;
        return (
          depths[index] === 0 &&
          isKeywordToken({ token, keywords: MUTATING_KEYWORDS })
        );
      });
    if (!hasMutatingToken) {
      return;
    }
    const verbIndex = getStatementVerbIndex({ tokens, statementStartIndex });
    if (
      verbIndex !== undefined &&
      isKeywordToken({ token: tokens[verbIndex], keywords: MUTATING_KEYWORDS })
    ) {
      indexes.push(verbIndex);
      return;
    }
    hasUnresolvedMutation = true;
  });

  return { indexes, hasUnresolvedMutation };
}

/** Returns each mutating statement's resolved leading mutation verb index. */
export function getTopLevelMutationIndexes(
  tokens: readonly SqlToken[],
): number[] {
  return getTopLevelMutationStatementAnalysis(tokens).indexes;
}

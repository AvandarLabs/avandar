import { isDefined } from "@avandar/utils";
import type { SqlToken } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer.types";

type KeywordIndexOptions = {
  depth?: number;
  endIndex: number;
  keyword: string;
  startIndex: number;
  tokens: readonly SqlToken[];
};

/**
 * Matches one unquoted SQL word, such as `café`, at `lastIndex`.
 * `hasUnsupportedSqlSyntax` checks SQL with it and `getSqlTokens` splits SQL
 * with the same pattern, so both agree on where a word ends.
 *
 * The regex is sticky and keeps state: set `lastIndex` before every match.
 */
export const UNICODE_SQL_WORD_STICKY_REGEX =
  /[\p{ID_Start}_][\p{ID_Continue}$]*/uy;

/**
 * The non-breaking space, the only non-ASCII character read as whitespace.
 * `hasUnsupportedSqlSyntax` decides where DuckDB reads it that way too.
 */
export const SUPPORTED_NON_ASCII_SPACE = "\u00a0";

// No `i` flag: with `u` it also folds non-ASCII letters such as `ſ` to ASCII.
const SQL_TOKEN_REGEX = new RegExp(
  [
    String.raw`(?<comment>--[^\n\r]*|/\*[\s\S]*?\*/)`,
    "(?<string>'(?:''|[^'])*')",
    '(?<quoted>"(?:""|[^"])*"|`(?:``|[^`])*`)',
    "(?<uuid>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-" +
      "[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})",
    `(?<word>${UNICODE_SQL_WORD_STICKY_REGEX.source})`,
    "(?<symbol>[(),.;])",
    String.raw`(?<other>[^\t\n\v\f\r ${SUPPORTED_NON_ASCII_SPACE}])`,
  ].join("|"),
  "gu",
);

function _getTokenFromMatch(match: RegExpExecArray): SqlToken | undefined {
  const groups = match.groups;
  if (groups?.comment !== undefined) {
    return undefined;
  }
  if (groups?.string !== undefined) {
    return {
      kind: "string",
      value: groups.string.slice(1, -1).replaceAll("''", "'"),
    };
  }
  if (groups?.quoted !== undefined) {
    return {
      kind: "identifier",
      value: groups.quoted
        .slice(1, -1)
        .replaceAll('""', '"')
        .replaceAll("``", "`"),
      isQuoted: true,
    };
  }
  const identifier = groups?.uuid ?? groups?.word;
  if (identifier !== undefined) {
    return { kind: "identifier", value: identifier };
  }
  if (groups?.symbol !== undefined) {
    return { kind: "symbol", value: groups.symbol };
  }
  return { kind: "other", value: groups?.other ?? "" };
}

/** Splits SQL into tokens, dropping comments. */
export function getSqlTokens(sql: string): SqlToken[] {
  return Array.from(sql.matchAll(SQL_TOKEN_REGEX))
    .map(_getTokenFromMatch)
    .filter(isDefined);
}

/**
 * Returns whether a token is the structural symbol `value`. A string or quoted
 * name with the same text, such as `'('` or `"("`, is not a symbol, so it does
 * not open a parenthesis or end a statement.
 */
export function isSymbolToken(
  options: Readonly<{ token: SqlToken | undefined; value: string }>,
): boolean {
  return (
    options.token?.kind === "symbol" && options.token.value === options.value
  );
}

/** Returns whether the token at `index` immediately follows a `::` cast. */
export function isPrecededByDoubleColon(
  options: Readonly<{ tokens: readonly SqlToken[]; index: number }>,
): boolean {
  const { index, tokens } = options;
  const previous = tokens[index - 1];
  const beforePrevious = tokens[index - 2];
  return (
    previous?.kind === "other" &&
    previous.value === ":" &&
    beforePrevious?.kind === "other" &&
    beforePrevious.value === ":"
  );
}

/** Returns whether an unquoted identifier token is one of `keywords`. */
export function isKeywordToken(
  options: Readonly<{
    token: SqlToken | undefined;
    keywords: string | ReadonlySet<string>;
  }>,
): boolean {
  const { keywords, token } = options;
  if (token?.kind !== "identifier" || token.isQuoted === true) {
    return false;
  }
  // `toUpperCase` turns `ſ` into `S` and `ı` into `I`, and DuckDB does not.
  if (!/^[A-Za-z_]+$/.test(token.value)) {
    return false;
  }
  const keywordSet =
    typeof keywords === "string" ? new Set([keywords]) : keywords;
  return keywordSet.has(token.value.toUpperCase());
}

/** Returns the parenthesis nesting depth in effect at each token. */
export function getParenthesisDepths(tokens: readonly SqlToken[]): number[] {
  let depth = 0;
  return tokens.map((token) => {
    if (isSymbolToken({ token, value: ")" })) {
      depth -= 1;
    }
    const tokenDepth = depth;
    if (isSymbolToken({ token, value: "(" })) {
      depth += 1;
    }
    return tokenDepth;
  });
}

/** Returns the index of the `)` that closes the `(` at `openingIndex`. */
export function getClosingParenthesisIndex(
  options: Readonly<{ tokens: readonly SqlToken[]; openingIndex: number }>,
): number | undefined {
  const { openingIndex, tokens } = options;
  let depth = 0;
  const closingIndex = tokens.findIndex((token, index) => {
    if (index < openingIndex) {
      return false;
    }
    if (isSymbolToken({ token, value: "(" })) {
      depth += 1;
    } else if (isSymbolToken({ token, value: ")" })) {
      depth -= 1;
    }
    return depth === 0;
  });
  return closingIndex === -1 ? undefined : closingIndex;
}

/** Returns the index of the `;` ending the statement, or the token count. */
export function getStatementEndIndex(
  options: Readonly<{ tokens: readonly SqlToken[]; statementIndex: number }>,
): number {
  const { statementIndex, tokens } = options;
  const relativeEndIndex = tokens.slice(statementIndex).findIndex((token) => {
    return isSymbolToken({ token, value: ";" });
  });
  return relativeEndIndex === -1
    ? tokens.length
    : statementIndex + relativeEndIndex;
}

/** Returns the index of `keyword` within a token range, at `depth` if given. */
export function getKeywordIndex(
  options: Readonly<KeywordIndexOptions>,
): number | undefined {
  const { depth, endIndex, keyword, startIndex, tokens } = options;
  const depths = depth === undefined ? undefined : getParenthesisDepths(tokens);
  const relativeIndex = tokens
    .slice(startIndex, endIndex)
    .findIndex((token, relativeTokenIndex) => {
      const tokenIndex = startIndex + relativeTokenIndex;
      return (
        (depth === undefined || depths?.[tokenIndex] === depth) &&
        isKeywordToken({ token, keywords: keyword })
      );
    });
  return relativeIndex === -1 ? undefined : startIndex + relativeIndex;
}

/** Returns whether the token stream has unbalanced parentheses. */
export function hasInvalidTokenStructure(tokens: readonly SqlToken[]): boolean {
  const depths = getParenthesisDepths(tokens);
  return (
    depths.some((depth) => {
      return depth < 0;
    }) ||
    tokens.filter((token) => {
      return isSymbolToken({ token, value: "(" });
    }).length !==
      tokens.filter((token) => {
        return isSymbolToken({ token, value: ")" });
      }).length
  );
}

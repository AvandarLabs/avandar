import {
  SUPPORTED_NON_ASCII_SPACE,
  UNICODE_SQL_WORD_STICKY_REGEX,
} from "@/lib/sql/DuckDbSqlAnalyzer/duckDbSqlTokens";

/**
 * Where a quoted run of text ends: the index after its closing quote, with a
 * doubled quote read as part of the text. Undefined when it never closes.
 */
function _getQuotedEndIndex(
  options: Readonly<{ sql: string; quote: string; startIndex: number }>,
): number | undefined {
  const { quote, sql } = options;
  let searchIndex = options.startIndex + 1;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Jumps between quote characters with indexOf */
  while (searchIndex < sql.length) {
    const closingIndex = sql.indexOf(quote, searchIndex);
    if (closingIndex === -1) {
      return undefined;
    }
    if (sql[closingIndex + 1] !== quote) {
      return closingIndex + 1;
    }
    searchIndex = closingIndex + 2;
  }
  return undefined;
}

/** Where a `--` comment ends. DuckDB ends one at `\n` or at `\r`. */
function _getLineCommentEndIndex(
  options: Readonly<{ sql: string; startIndex: number }>,
): number {
  const lineEndOffset = options.sql.slice(options.startIndex).search(/[\n\r]/);
  return lineEndOffset === -1
    ? options.sql.length
    : options.startIndex + lineEndOffset;
}

/**
 * Where a `/* ... *\/` comment ends, or undefined when it never closes or
 * holds another `/*`. DuckDB nests block comments and the tokenizer does not,
 * so a nested comment is read as a different amount of code by each.
 */
function _getBlockCommentEndIndex(
  options: Readonly<{ sql: string; startIndex: number }>,
): number | undefined {
  const { sql, startIndex } = options;
  const closingIndex = sql.indexOf("*/", startIndex + 2);
  if (closingIndex === -1) {
    return undefined;
  }
  return sql.slice(startIndex + 2, closingIndex).includes("/*")
    ? undefined
    : closingIndex + 2;
}

/** Where the unquoted word at `startIndex` ends, or undefined without one. */
function _getWordEndIndex(
  options: Readonly<{ sql: string; startIndex: number }>,
): number | undefined {
  UNICODE_SQL_WORD_STICKY_REGEX.lastIndex = options.startIndex;
  return UNICODE_SQL_WORD_STICKY_REGEX.test(options.sql)
    ? UNICODE_SQL_WORD_STICKY_REGEX.lastIndex
    : undefined;
}

/**
 * Where the quoted text, comment, word, or single character at `startIndex`
 * ends. Undefined when the tokenizer cannot read it the way DuckDB does.
 */
function _getRunEndIndex(
  options: Readonly<{ sql: string; startIndex: number }>,
): number | undefined {
  const { sql, startIndex } = options;
  const character = sql[startIndex] ?? "";
  if (character === "'" || character === '"' || character === "`") {
    return _getQuotedEndIndex({ sql, quote: character, startIndex });
  }
  if (sql.startsWith("--", startIndex)) {
    return _getLineCommentEndIndex({ sql, startIndex });
  }
  if (sql.startsWith("/*", startIndex)) {
    return _getBlockCommentEndIndex({ sql, startIndex });
  }
  const wordEndIndex = _getWordEndIndex({ sql, startIndex });
  if (wordEndIndex !== undefined) {
    const isEscapeStringPrefix =
      wordEndIndex === startIndex + 1 &&
      (character === "e" || character === "E") &&
      sql[wordEndIndex] === "'";
    return isEscapeStringPrefix ? undefined : wordEndIndex;
  }
  const isPlainCharacter =
    character === SUPPORTED_NON_ASCII_SPACE ||
    (character !== "$" && character.charCodeAt(0) <= 0x7f);
  return isPlainCharacter ? startIndex + 1 : undefined;
}

/**
 * Whether DuckDB can read a non-breaking space after `run` as part of a name.
 *
 * DuckDB replaces non-breaking spaces before it splits SQL into words. That
 * step skips quoted text and `--` comments, but it does not know block
 * comments or names that hold a `$`. A quote, `--`, or `$` in one of those
 * makes it skip real SQL, and any non-breaking space there joins two words.
 */
function _canHideNonBreakingSpaces(run: string): boolean {
  if (run.startsWith("/*")) {
    return /['"$]|--/.test(run);
  }
  return /^[^'"`-]/.test(run) && run.includes("$");
}

/**
 * Reports whether the SQL uses syntax the tokenizer reads differently from
 * DuckDB, so the tokens cannot be trusted to show what DuckDB will run.
 *
 * The tokenizer knows plain strings, quoted identifiers, `--` comments, flat
 * block comments, and unquoted words made of Unicode letters and digits.
 * DuckDB also nests block comments, takes backslash escapes inside `E'...'`
 * strings, quotes strings with `$tag$...$tag$`, takes `$1` parameters, and
 * reads other non-ASCII text, such as symbols and wide spaces, as part of a
 * name or as whitespace. In each of those the tokenizer can split words or end
 * a string or comment where DuckDB does not, which hides a relation from the
 * analysis. Text that never closes is refused for the same reason.
 *
 * A `$` is plain text only inside a quoted run, a comment, or an unquoted word
 * such as `price$`. Any non-ASCII text is accepted inside quoted strings,
 * quoted identifiers, and comments. A non-breaking space elsewhere is accepted
 * only where DuckDB is sure to read it as whitespace.
 */
export function hasUnsupportedSqlSyntax(sql: string): boolean {
  let index = 0;
  let canHideSpaces = false;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Character scan with variable-width steps */
  while (index < sql.length) {
    const endIndex = _getRunEndIndex({ sql, startIndex: index });
    if (endIndex === undefined) {
      return true;
    }
    const run = sql.slice(index, endIndex);
    // DuckDB also keeps a non-breaking space that ends the SQL in the name.
    if (
      run === SUPPORTED_NON_ASCII_SPACE &&
      (canHideSpaces || endIndex === sql.length)
    ) {
      return true;
    }
    canHideSpaces = canHideSpaces || _canHideNonBreakingSpaces(run);
    index = endIndex;
  }
  return false;
}

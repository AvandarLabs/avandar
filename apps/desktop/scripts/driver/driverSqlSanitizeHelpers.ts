/*
 * Bounded, deterministic line-oriented SQL redaction for driver logs and
 * diagnostics. Preserves stack traces, crash reasons, and ordinary UI prose.
 */

import { TRUNCATED_LOG_HEADER } from "./driverLogCaptureHelpers";

type SqlScanMode = "none" | "sql" | "await-from" | "after-truncation";
type SqlScanState = { output: string[]; mode: SqlScanMode };
type SqlStartResult = { redacted: string; mode: SqlScanMode };

const MAX_FROM_LOOKAHEAD_LINES = 50;
const TAG_PREFIX_PATTERN = /^(?:\[[^\]\r\n]+\] )+/;
const TIMESTAMP_PREFIX_PATTERN =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?[ \t]+(?:TRACE|DEBUG|INFO|WARN(?:ING)?|ERROR|FATAL)[ \t]+(?:\S+: )?(?:\[[^\]\r\n]+\] )*/;
const SINGLE_QUOTED_SQL = "'[^'\\r\\n]*(?:'|(?=\\r|\\n|$))";
const SQL_CHAR = `(?:${SINGLE_QUOTED_SQL}|[^'\\r\\n;])`;
const SINGLE_QUOTED_STRIP_PATTERN = new RegExp(SINGLE_QUOTED_SQL, "g");
const LEADING_SQL_STATEMENT_PATTERN = new RegExp(`^\\s*${SQL_CHAR}+;?`);
const INLINE_SQL_PATTERNS: readonly RegExp[] = [
  new RegExp(
    `\\b(?:WITH[ \\t]+(?:RECURSIVE[ \\t]+)?[\`"\\[\\w.]+[ \\t]+AS[ \\t]*\\(${SQL_CHAR}*|(?:INSERT(?:[ \\t]+OR[ \\t]+\\w+)?|REPLACE)[ \\t]+INTO[ \\t]+${SQL_CHAR}+|UPDATE[ \\t]+[\`"\\[\\w.]+[ \\t]+SET[ \\t]+${SQL_CHAR}+|DELETE[ \\t]+FROM[ \\t]+${SQL_CHAR}+|(?:CREATE|ALTER|DROP)[ \\t]+(?:TEMP(?:ORARY)?[ \\t]+)?(?:TABLE|INDEX|VIEW|TRIGGER|SCHEMA|FUNCTION|POLICY)\\b${SQL_CHAR}*|PRAGMA[ \\t]+[A-Za-z0-9_.]+[ \\t]*(?:=|\\()${SQL_CHAR}*);?`,
    "gi",
  ),
  new RegExp(
    `\\b(?:SELECT|select)[ \\t]+(?:${SQL_CHAR}+?\\b(?:FROM|from)[ \\t]+${SQL_CHAR}+|(?:(?:DISTINCT|distinct)[ \\t]+)?(?:${SINGLE_QUOTED_SQL}|\\*|[A-Za-z_][\\w.]*[ \\t]*\\([^)\\r\\n]*\\)|\\d+(?:\\.\\d+)?(?=[ \\t]*(?:,|;|\\b(?:AS|as|FROM|from|WHERE|where)\\b)|$|\\r|\\n))${SQL_CHAR}*);?`,
    "g",
  ),
];
const MULTILINE_SELECT_START_PATTERN = /\b(?:SELECT|select)\b[^\r\n]*(?=\r?$)/;
const SQL_FROM_CLAUSE_PATTERN = /^\s*(?:FROM|from)\b/;
const SQL_INLINE_FROM_PATTERN = /\b(?:FROM|from)\b/;
const STACK_FRAME_PATTERN = /^\s*at\s/;
const LOG_BOUNDARY_LINE_PATTERN =
  /^(?:\[|\d{4}-\d{2}-\d{2}|(?:FATAL|ERROR|WARN|INFO|DEBUG|TRACE)\s*[:|[])/;
const SQL_CONT_UPPER =
  "FROM|WHERE|AND|OR|JOIN|LEFT|RIGHT|INNER|OUTER|FULL|CROSS|NATURAL|ON|USING|GROUP[ \\t]+BY|HAVING|ORDER[ \\t]+BY|LIMIT|OFFSET|UNION|INTERSECT|EXCEPT|VALUES|SET|RETURNING|INTO|WITH|AS|CASE|WHEN|THEN|ELSE|END|IN|NOT|IS|NULL|EXISTS|BETWEEN|LIKE|ILIKE|ON[ \\t]+CONFLICT|DO[ \\t]+(?:NOTHING|UPDATE)";
const STRONG_TRUNCATED_UPPER =
  "FROM|WHERE|SET|VALUES|AND|OR|(?:(?:LEFT|RIGHT|INNER|OUTER|FULL|CROSS|NATURAL)[ \\t]+)*JOIN|GROUP[ \\t]+BY|ORDER[ \\t]+BY|HAVING|LIMIT|OFFSET|RETURNING|UNION|INTERSECT|EXCEPT|ON[ \\t]+CONFLICT";
const SQL_CONTINUATION_LINE_PATTERN = new RegExp(
  `^(?:\\s*(?:(?:${SQL_CONT_UPPER}|${SQL_CONT_UPPER.toLowerCase()})\\b|[(),'])| {2,}|\\t)`,
);
const STRONG_TRUNCATED_SQL_CLAUSE_PATTERN = new RegExp(
  `^\\s*(?:${STRONG_TRUNCATED_UPPER}|${STRONG_TRUNCATED_UPPER.toLowerCase()})\\b`,
);
const MULTILINE_CLAUSE_STARTERS: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [
    /\b(?:UPDATE|update)[ \t]+[`"[\w.]+[ \t]+(?:SET|set)[ \t]*(?=\r?$)/,
    SQL_CONTINUATION_LINE_PATTERN,
  ],
  [/\b(?:UPDATE|update)[ \t]+[`"[\w.]+[ \t]*(?=\r?$)/, /^\s*(?:SET|set)\b/],
  [/\b(?:DELETE|delete)[ \t]*(?=\r?$)/, SQL_FROM_CLAUSE_PATTERN],
  [
    /\b(?:INSERT(?:[ \t]+OR[ \t]+\w+)?|REPLACE|insert(?:[ \t]+or[ \t]+\w+)?|replace)[ \t]*(?=\r?$)/,
    /^\s*(?:INTO|into)\b/,
  ],
];

function _splitLogPrefix(line: string): { prefix: string; body: string } {
  const tags = TAG_PREFIX_PATTERN.exec(line)?.[0] ?? "";
  const ts = TIMESTAMP_PREFIX_PATTERN.exec(line.slice(tags.length))?.[0] ?? "";
  const cut = tags.length + ts.length;
  return { prefix: line.slice(0, cut), body: line.slice(cut) };
}

function _nextSqlModeFromTail(text: string): "none" | "sql" {
  const stripped = text.replace(SINGLE_QUOTED_STRIP_PATTERN, "").trim();
  return stripped.endsWith(";") ? "none" : "sql";
}

function _isSqlStopBoundary(body: string): boolean {
  const trimmed = body.trim();
  return (
    trimmed.length === 0 ||
    STACK_FRAME_PATTERN.test(body) ||
    LOG_BOUNDARY_LINE_PATTERN.test(trimmed)
  );
}

function _hasUpcomingFromClause(
  options: Readonly<{ lines: readonly string[]; startIndex: number }>,
): boolean {
  const end = options.startIndex + 1 + MAX_FROM_LOOKAHEAD_LINES;
  let stopped = false;
  return options.lines.slice(options.startIndex + 1, end).some((candidate) => {
    if (stopped) {
      return false;
    }
    const { body } = _splitLogPrefix(candidate);
    if (_isSqlStopBoundary(body)) {
      stopped = true;
      return false;
    }
    return SQL_FROM_CLAUSE_PATTERN.test(body);
  });
}

function _matchMultilineStarter(
  options: Readonly<{ body: string; nextLine: string }>,
): SqlStartResult | undefined {
  const nextBody = _splitLogPrefix(options.nextLine).body;
  const starter = _isSqlStopBoundary(nextBody)
    ? undefined
    : MULTILINE_CLAUSE_STARTERS.find(([startRe, nextRe]) => {
        return startRe.test(options.body) && nextRe.test(nextBody);
      });
  return starter !== undefined
    ? {
        redacted: options.body.replace(starter[0], "[REDACTED_SQL]"),
        mode: _nextSqlModeFromTail(options.body),
      }
    : undefined;
}

function _redactSqlStartLine(
  options: Readonly<{ lines: readonly string[]; index: number; body: string }>,
): SqlStartResult | undefined {
  const { lines, index, body } = options;
  let lastMatch = "";
  const redacted = INLINE_SQL_PATTERNS.reduce((current, pattern) => {
    return current.replace(pattern, (found) => {
      lastMatch = found;
      return "[REDACTED_SQL]";
    });
  }, body);
  if (lastMatch.length > 0) {
    const nextMode = _nextSqlModeFromTail(lastMatch);
    const unquotedBody = body.replace(SINGLE_QUOTED_STRIP_PATTERN, "");
    const awaitsFrom =
      nextMode === "sql" &&
      MULTILINE_SELECT_START_PATTERN.test(body) &&
      !SQL_INLINE_FROM_PATTERN.test(unquotedBody) &&
      _hasUpcomingFromClause({ lines, startIndex: index });
    return { redacted, mode: awaitsFrom ? "await-from" : nextMode };
  }
  if (
    MULTILINE_SELECT_START_PATTERN.test(body) &&
    !body.trim().endsWith(".") &&
    _hasUpcomingFromClause({ lines, startIndex: index })
  ) {
    return {
      redacted: body.replace(MULTILINE_SELECT_START_PATTERN, "[REDACTED_SQL]"),
      mode: "await-from",
    };
  }
  return _matchMultilineStarter({ body, nextLine: lines[index + 1] ?? "" });
}

function _consumeActiveSqlLine(
  options: Readonly<{ state: SqlScanState; prefix: string; body: string }>,
): boolean {
  const { state, prefix, body } = options;
  if (state.mode === "after-truncation") {
    state.mode = "none";
    if (STRONG_TRUNCATED_SQL_CLAUSE_PATTERN.test(body)) {
      const match = LEADING_SQL_STATEMENT_PATTERN.exec(body)?.[0] ?? body;
      const redacted = body.replace(
        LEADING_SQL_STATEMENT_PATTERN,
        "[REDACTED_SQL]",
      );
      state.output.push(`${prefix}${redacted}`);
      state.mode = _nextSqlModeFromTail(match);
      return true;
    }
  }
  if (state.mode === "await-from") {
    if (SQL_FROM_CLAUSE_PATTERN.test(body)) {
      state.mode = _nextSqlModeFromTail(body);
    }
    return true;
  }
  if (
    state.mode === "sql" &&
    !_isSqlStopBoundary(body) &&
    SQL_CONTINUATION_LINE_PATTERN.test(body)
  ) {
    state.mode = _nextSqlModeFromTail(body);
    return true;
  }
  return false;
}

/**
 * Redacts single-line, multiline, log-prefixed, and front-truncated SQL
 * statements from driver logs in linear time while preserving stack traces,
 * crash reasons, and ordinary UI prose.
 *
 * Called by `sanitizeDriverText` after repo-root normalization and credential
 * redaction, before private path redaction.
 */
export function redactSqlStatements(text: string): string {
  const lines = text.split("\n");
  const state: SqlScanState = { output: [], mode: "none" };
  lines.forEach((line, index) => {
    const { prefix, body } = _splitLogPrefix(line);
    if (body.trim() === TRUNCATED_LOG_HEADER) {
      state.output.push(line);
      state.mode = "after-truncation";
      return;
    }
    if (_consumeActiveSqlLine({ state, prefix, body })) {
      return;
    }
    const started = _redactSqlStartLine({ lines, index, body });
    if (started !== undefined) {
      state.output.push(`${prefix}${started.redacted}`);
      state.mode = started.mode;
      return;
    }
    state.output.push(line);
    state.mode = "none";
  });
  return state.output.join("\n");
}

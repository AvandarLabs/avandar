/*
 * Secret, credential, multiline SQL, and private filesystem path sanitization
 * helpers shared across driver logs, evidence reports, and WDIO specs.
 */

import { homedir } from "node:os";

const REGEX_META_PATTERN = /[.*+?^${}()|[\]\\]/g;
const COOKIE_HEADER_PATTERN = /\b((?:Set-)?Cookie\s*:\s*)[^\r\n]+/gi;
const AUTH_HEADER_PATTERN =
  /\b(Authorization\s*:\s*)(?:(?:Bearer|Basic)\s+)?[^\s"',;\r\n]+/gi;
const BEARER_OR_BASIC_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi;
const JWT_PATTERN =
  /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g;
const CREDENTIALED_URL_PATTERN =
  /(\b(?:https?|wss?|postgres(?:ql)?|ftp):\/\/)[^/\s:@]+:[^/\s@]+@/gi;
const SENSITIVE_QUERY_PATTERN =
  /([?&](?:token|access_token|refresh_token|id_token|apikey|api_key|secret|password|passwd|code|key|client_secret)=)[^&\s"'#]+/gi;
const SENSITIVE_KEY_LIST =
  "password|passwd|secret|client_secret|access_token|refresh_token|session_token|api_key|apikey|anon_key|service_role_key|token|cookie|set-cookie";
const DOUBLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*")((?:\\\\.|[^"\\\\\\r\\n])+)(")`,
  "gi",
);
const SINGLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*')((?:\\\\.|[^'\\\\\\r\\n])+)(')`,
  "gi",
);
const UNCLOSED_DOUBLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*")((?:\\\\.|[^"\\\\\\r\\n])+)(?=$|\\r?\\n)`,
  "gi",
);
const UNCLOSED_SINGLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*')((?:\\\\.|[^'\\\\\\r\\n])+)(?=$|\\r?\\n)`,
  "gi",
);
const UNQUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*)([^"'\\s,;}\\]\\r\\n]+)`,
  "gi",
);

const QUOTED_POSIX_HOME_PATTERN =
  /(["'])\/(?:Users|home)\/[^/"'\r\n]+(?:(\/[^"'\r\n]*))?\1/g;
const UNQUOTED_POSIX_HOME_PATTERN =
  /\/(?:Users|home)\/[^/\s"'\\:;,)\]}\r\n]+(?:(\/[^\s"':;,)\]}\r\n]*))?/g;
const QUOTED_WIN_HOME_PATTERN =
  /(["'])[A-Za-z]:[\\/]Users[\\/][^\\/"'\r\n]+(?:([\\/][^"'\r\n]*))?\1/gi;
const UNQUOTED_WIN_HOME_PATTERN =
  /[A-Za-z]:[\\/]Users[\\/][^\\/\s"':;,)\]}\r\n]+(?:([\\/][^\s"':;,)\]}\r\n]*))?/gi;
const QUOTED_VOLUME_PATTERN = /(["'])\/Volumes\/[^"'\r\n]+\1/g;
const UNQUOTED_VOLUME_PATTERN = /\/Volumes\/[^\s"':;,)\]}\r\n]+/g;
const QUOTED_MOUNT_PATTERN = /(["'])\/(?:mnt|media)\/[^"'\r\n]+\1/g;
const UNQUOTED_MOUNT_PATTERN = /\/(?:mnt|media)\/[^\s"':;,)\]}\r\n]+/g;
const QUOTED_DRIVE_PATTERN = /(["'])[D-Zd-z]:[\\/][^"'\r\n]+\1/g;
const UNQUOTED_DRIVE_PATTERN = /\b[D-Zd-z]:[\\/][^\s"':;,)\]}\r\n]+/g;

const INLINE_SQL_PATTERNS: readonly RegExp[] = [
  /\bWITH\s+(?:RECURSIVE\s+)?[`"[\w.]+\s+AS\s*\([^\r\n;]*;?/gi,
  /\bSELECT\s+[^\r\n;]+?\bFROM\s+[^\r\n;]+;?/gi,
  /\bSELECT\s+(?:DISTINCT\s+)?(?:(?:'(?:''|[^'])*')|(?:\d+(?:\.\d+)?)|\*|(?:[A-Za-z_][\w.]*\s*\([^)\r\n]*\)))(?:[^\r\n;]*);?/gi,
  /\b(?:INSERT(?:\s+OR\s+\w+)?|REPLACE)\s+INTO\s+[^\r\n;]+;?/gi,
  /\bUPDATE\s+[`"[\w.]+\s+SET\s+[^\r\n;]+;?/gi,
  /\bDELETE\s+FROM\s+[^\r\n;]+;?/gi,
  /\b(?:CREATE|ALTER|DROP)\s+(?:TEMP(?:ORARY)?\s+)?(?:TABLE|INDEX|VIEW|TRIGGER|SCHEMA|FUNCTION|POLICY)\b[^\r\n;]*;?/gi,
  /\bPRAGMA\s+[A-Za-z0-9_.]+\s*(?:=|\()[^\r\n;]*;?/gi,
];

const MULTILINE_SELECT_START_PATTERN = /\bSELECT\b[^\r\n]*$/i;
const MULTILINE_UPDATE_START_PATTERN = /\bUPDATE\s+[`"[\w.]+\s*$/i;
const MULTILINE_DELETE_START_PATTERN = /\bDELETE\s*$/i;
const SQL_FOLLOWING_CLAUSE_PATTERN =
  /^\s*(?:FROM|JOIN|LEFT\s+JOIN|RIGHT\s+JOIN|INNER\s+JOIN|OUTER\s+JOIN|CROSS\s+JOIN|WHERE|GROUP\s+BY|HAVING|ORDER\s+BY|LIMIT|OFFSET|UNION|INTERSECT|EXCEPT|INTO)\b/i;
const SQL_SET_CLAUSE_PATTERN = /^\s*SET\b/i;
const SQL_FROM_CLAUSE_PATTERN = /^\s*FROM\b/i;
const LOG_BOUNDARY_LINE_PATTERN =
  /^(?:\[|\d{4}-\d{2}-\d{2}|(?:FATAL|ERROR|WARN|INFO|DEBUG|TRACE)\s*[:|[])/;
const SQL_CONTINUATION_LINE_PATTERN =
  /^\s*(?:(?:FROM|WHERE|AND|OR|JOIN|LEFT|RIGHT|INNER|OUTER|FULL|CROSS|NATURAL|ON|USING|GROUP\s+BY|HAVING|ORDER\s+BY|LIMIT|OFFSET|UNION|INTERSECT|EXCEPT|VALUES|SET|RETURNING|INTO|WITH|AS|CASE|WHEN|THEN|ELSE|END|IN|NOT|IS|NULL|EXISTS|BETWEEN|LIKE|ILIKE|ON\s+CONFLICT|DO\s+(?:NOTHING|UPDATE))\b|[(),'])/i;

function _escapeRegExp(value: string): string {
  return value.replace(REGEX_META_PATTERN, "\\$&");
}

function _redactLiteralValues(
  options: Readonly<{
    text: string;
    values: readonly string[];
    replacement: string;
  }>,
): string {
  return options.values.reduce((current, candidate) => {
    if (candidate.length === 0) {
      return current;
    }
    const matcher = new RegExp(_escapeRegExp(candidate), "g");
    return current.replace(matcher, options.replacement);
  }, options.text);
}

function _formatHomeRedaction(
  options: Readonly<{ quote?: string; subpath?: string }>,
): string {
  const core =
    options.subpath !== undefined && options.subpath.length > 0
      ? "<home>/<redacted-path>"
      : "<home>";
  return options.quote !== undefined
    ? `${options.quote}${core}${options.quote}`
    : core;
}

function _redactRepoRootPath(
  options: Readonly<{ text: string; repoRoot?: string }>,
): string {
  if (options.repoRoot === undefined || options.repoRoot.trim().length === 0) {
    return options.text;
  }
  const normalizedRepo = options.repoRoot.trim().replace(/[\\/]+$/, "");
  if (normalizedRepo.length === 0) {
    return options.text;
  }
  const repoPattern = new RegExp(
    `${_escapeRegExp(normalizedRepo)}(?=$|[\\\\/\\s"'\\):,;])`,
    "g",
  );
  return options.text.replace(repoPattern, "<repo>");
}

function _redactActiveHomePath(
  options: Readonly<{ text: string; homeDir: string }>,
): string {
  const normalizedHome = options.homeDir.replace(/[\\/]+$/, "");
  if (normalizedHome.length === 0) {
    return options.text;
  }
  const escaped = _escapeRegExp(normalizedHome);
  const quotedPattern = new RegExp(
    `(["'])${escaped}(?:([\\\\/][^"'\\r\\n]*))?\\1`,
    "g",
  );
  const unquotedPattern = new RegExp(
    `${escaped}(?:([\\\\/][^\\s"':;,\\)\\]}\\r\\n]*))?`,
    "g",
  );
  return options.text
    .replace(
      quotedPattern,
      (_m, quote: string, subpath: string | undefined) => {
        return _formatHomeRedaction({ quote, subpath });
      },
    )
    .replace(unquotedPattern, (_m, subpath: string | undefined) => {
      return _formatHomeRedaction({ subpath });
    });
}

function _redactPrivatePaths(
  options: Readonly<{ text: string; homeDir: string; repoRoot?: string }>,
): string {
  const withRepo = _redactRepoRootPath({
    text: options.text,
    repoRoot: options.repoRoot,
  });
  return _redactActiveHomePath({ text: withRepo, homeDir: options.homeDir })
    .replace(
      QUOTED_POSIX_HOME_PATTERN,
      (_m, quote: string, subpath: string | undefined) => {
        return _formatHomeRedaction({ quote, subpath });
      },
    )
    .replace(UNQUOTED_POSIX_HOME_PATTERN, (_m, subpath: string | undefined) => {
      return _formatHomeRedaction({ subpath });
    })
    .replace(
      QUOTED_WIN_HOME_PATTERN,
      (_m, quote: string, subpath: string | undefined) => {
        return _formatHomeRedaction({ quote, subpath });
      },
    )
    .replace(UNQUOTED_WIN_HOME_PATTERN, (_m, subpath: string | undefined) => {
      return _formatHomeRedaction({ subpath });
    })
    .replace(QUOTED_VOLUME_PATTERN, "$1<volume>/<redacted-path>$1")
    .replace(UNQUOTED_VOLUME_PATTERN, "<volume>/<redacted-path>")
    .replace(QUOTED_MOUNT_PATTERN, "$1<mount>/<redacted-path>$1")
    .replace(UNQUOTED_MOUNT_PATTERN, "<mount>/<redacted-path>")
    .replace(QUOTED_DRIVE_PATTERN, "$1<drive>/<redacted-path>$1")
    .replace(UNQUOTED_DRIVE_PATTERN, "<drive>/<redacted-path>");
}

function _isSqlContinuationLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length === 0 || LOG_BOUNDARY_LINE_PATTERN.test(trimmed)) {
    return false;
  }
  if (SQL_CONTINUATION_LINE_PATTERN.test(line)) {
    return true;
  }
  return /^\s{2,}|\t/.test(line);
}

function _redactInlineSqlLine(line: string): {
  redacted: string;
  matched: boolean;
} {
  let matched = false;
  const redacted = INLINE_SQL_PATTERNS.reduce((current, pattern) => {
    const replaced = current.replace(pattern, "[REDACTED_SQL]");
    if (replaced !== current) {
      matched = true;
    }
    return replaced;
  }, line);
  return { redacted, matched };
}

function _matchMultilineSqlStart(
  options: Readonly<{ line: string; nextLine: string }>,
): string | undefined {
  const { line, nextLine } = options;
  if (
    MULTILINE_SELECT_START_PATTERN.test(line) &&
    !line.trim().endsWith(".") &&
    (SQL_FOLLOWING_CLAUSE_PATTERN.test(nextLine) || /^\s{2,}|\t/.test(nextLine))
  ) {
    return line.replace(MULTILINE_SELECT_START_PATTERN, "[REDACTED_SQL]");
  }
  if (
    MULTILINE_UPDATE_START_PATTERN.test(line) &&
    SQL_SET_CLAUSE_PATTERN.test(nextLine)
  ) {
    return line.replace(MULTILINE_UPDATE_START_PATTERN, "[REDACTED_SQL]");
  }
  if (
    MULTILINE_DELETE_START_PATTERN.test(line) &&
    SQL_FROM_CLAUSE_PATTERN.test(nextLine)
  ) {
    return line.replace(MULTILINE_DELETE_START_PATTERN, "[REDACTED_SQL]");
  }
  return undefined;
}

function _redactSqlStatements(text: string): string {
  const lines = text.split("\n");
  const initialState = { output: [] as string[], inSqlBlock: false };
  const finalState = lines.reduce((state, line, index) => {
    const trimmed = line.trim();
    if (state.inSqlBlock && _isSqlContinuationLine(line)) {
      return {
        output: state.output,
        inSqlBlock: !trimmed.endsWith(";"),
      };
    }
    const inlineResult = _redactInlineSqlLine(line);
    if (inlineResult.matched) {
      return {
        output: [...state.output, inlineResult.redacted],
        inSqlBlock: !trimmed.endsWith(";"),
      };
    }
    const multilineStart = _matchMultilineSqlStart({
      line,
      nextLine: lines[index + 1] ?? "",
    });
    if (multilineStart !== undefined) {
      return {
        output: [...state.output, multilineStart],
        inSqlBlock: !trimmed.endsWith(";"),
      };
    }
    return { output: [...state.output, line], inSqlBlock: false };
  }, initialState);
  return finalState.output.join("\n");
}

/**
 * Strips credentials, tokens, headers, multiline and literal SQL statements,
 * and private home or mounted paths from driver diagnostics while preserving
 * repo-relative paths and readable crash or UI messages.
 */
export function sanitizeDriverText(
  text: string,
  options: Readonly<{
    homeDir?: string;
    repoRoot?: string;
    extraRedactions?: readonly string[];
  }> = {},
): string {
  const activeHome = options.homeDir ?? homedir();
  const withPathsRedacted = _redactPrivatePaths({
    text,
    homeDir: activeHome,
    repoRoot: options.repoRoot,
  });
  const withExtrasRedacted = _redactLiteralValues({
    text: withPathsRedacted,
    values: options.extraRedactions ?? [],
    replacement: "[REDACTED]",
  });
  const withSecretsRedacted = withExtrasRedacted
    .replace(COOKIE_HEADER_PATTERN, "$1[REDACTED]")
    .replace(AUTH_HEADER_PATTERN, "$1[REDACTED]")
    .replace(BEARER_OR_BASIC_PATTERN, "$1 [REDACTED]")
    .replace(JWT_PATTERN, "[REDACTED_JWT]")
    .replace(CREDENTIALED_URL_PATTERN, "$1[REDACTED]@")
    .replace(SENSITIVE_QUERY_PATTERN, "$1[REDACTED]")
    .replace(DOUBLE_QUOTED_SECRET_PATTERN, "$1[REDACTED]$3")
    .replace(SINGLE_QUOTED_SECRET_PATTERN, "$1[REDACTED]$3")
    .replace(UNCLOSED_DOUBLE_QUOTED_SECRET_PATTERN, "$1[REDACTED]")
    .replace(UNCLOSED_SINGLE_QUOTED_SECRET_PATTERN, "$1[REDACTED]")
    .replace(UNQUOTED_SECRET_PATTERN, "$1[REDACTED]");
  return _redactSqlStatements(withSecretsRedacted);
}

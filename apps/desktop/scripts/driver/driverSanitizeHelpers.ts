/*
 * Secret, credential, SQL, and private filesystem path sanitization helpers
 * shared across driver logs, evidence reports, and WDIO specs.
 */

import { homedir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { redactSqlStatements } from "./driverSqlSanitizeHelpers";

const DEFAULT_REPO_ROOT = resolve(
  fileURLToPath(new URL("../../../..", import.meta.url)),
);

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
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*")((?:\\\\[^\\r\\n]|[^"\\\\\\r\\n])+)(")`,
  "gi",
);
const SINGLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*')((?:\\\\[^\\r\\n]|[^'\\\\\\r\\n])+)(')`,
  "gi",
);
const UNCLOSED_DOUBLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*")((?:(?:\\\\[^\\r\\n]|[^"\\\\\\r\\n])+\\\\?|\\\\))(?=[\\r\\n]|$)`,
  "gi",
);
const UNCLOSED_SINGLE_QUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*')((?:(?:\\\\[^\\r\\n]|[^'\\\\\\r\\n])+\\\\?|\\\\))(?=[\\r\\n]|$)`,
  "gi",
);
const UNQUOTED_SECRET_PATTERN = new RegExp(
  `((?:"|')?(?:${SENSITIVE_KEY_LIST})(?:"|')?\\s*[:=]\\s*)([^"'\\s,;}\\]\\r\\n]+)`,
  "gi",
);

const UNQUOTED_PATH_CHAR = "(?:[^\\s\"':;,)\\]}|]|'(?=[A-Za-z0-9]))";
const UNQUOTED_PATH_STOP = [
  "['\"({]?[A-Za-z0-9_-]+['\"]?[ \\t]*[:=]",
  "(?:https?|wss?|postgres(?:ql)?|ftp):\\/\\/",
  "\\[REDACTED(?:_SQL|_JWT)?\\]",
  "(?:Bearer|Basic)[ \\t]+\\[REDACTED\\]",
  "<(?:repo|home|volume|mount|drive)>",
].join("|");
const UNQUOTED_SPACE_SEGMENTS = `(?: +(?!(?:${UNQUOTED_PATH_STOP}))${UNQUOTED_PATH_CHAR}+)*`;
const UNQUOTED_SUBPATH_NONEMPTY = `${UNQUOTED_PATH_CHAR}+${UNQUOTED_SPACE_SEGMENTS}`;

const GENERIC_HOME_PATTERNS: ReadonlyArray<
  readonly [RegExp, string | undefined]
> = [
  [/"\/(?:Users|home)\/[^/"\r\n]+(?:(\/[^"\r\n]*))?"/g, '"'],
  [/'\/(?:Users|home)\/[^/'\r\n]+(?:(\/[^'\r\n]*))?'/g, "'"],
  [
    new RegExp(
      `\\/(?:Users|home)\\/[^/\\s"'\\\\:;,\\)\\]}|]+(?:(\\/(?:${UNQUOTED_SUBPATH_NONEMPTY})?))?`,
      "g",
    ),
    undefined,
  ],
  [/"[A-Za-z]:[\\/]Users[\\/][^\\/"\r\n]+(?:([\\/][^"\r\n]*))?"/gi, '"'],
  [/'[A-Za-z]:[\\/]Users[\\/][^\\/'\r\n]+(?:([\\/][^'\r\n]*))?'/gi, "'"],
  [
    new RegExp(
      `[A-Za-z]:[\\\\/]Users[\\\\/][^\\\\/\\s"':;,\\)\\]}|]+(?:([\\\\/](?:${UNQUOTED_SUBPATH_NONEMPTY})?))?`,
      "gi",
    ),
    undefined,
  ],
];

const MOUNT_PATH_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/"\/Volumes\/[^"\r\n]+"/g, '"<volume>/<redacted-path>"'],
  [/'\/Volumes\/[^'\r\n]+'/g, "'<volume>/<redacted-path>'"],
  [
    new RegExp(`\\/Volumes\\/${UNQUOTED_SUBPATH_NONEMPTY}`, "g"),
    "<volume>/<redacted-path>",
  ],
  [/"\/(?:mnt|media)\/[^"\r\n]+"/g, '"<mount>/<redacted-path>"'],
  [/'\/(?:mnt|media)\/[^'\r\n]+'/g, "'<mount>/<redacted-path>'"],
  [
    new RegExp(`\\/(?:mnt|media)\\/${UNQUOTED_SUBPATH_NONEMPTY}`, "g"),
    "<mount>/<redacted-path>",
  ],
  [/"[D-Zd-z]:[\\/][^"\r\n]+"/g, '"<drive>/<redacted-path>"'],
  [/'[D-Zd-z]:[\\/][^'\r\n]+'/g, "'<drive>/<redacted-path>'"],
  [
    new RegExp(`\\b[D-Zd-z]:[\\\\/]${UNQUOTED_SUBPATH_NONEMPTY}`, "g"),
    "<drive>/<redacted-path>",
  ],
];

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
  if (normalizedRepo.length === 0 || !options.text.includes(normalizedRepo)) {
    return options.text;
  }
  const repoPattern = new RegExp(
    `${_escapeRegExp(normalizedRepo)}(?=$|[\\\\/\\s"'\\):,;\\]}|])`,
    "g",
  );
  return options.text.replace(repoPattern, "<repo>");
}

function _redactActiveHomePath(
  options: Readonly<{ text: string; homeDir: string }>,
): string {
  const normalizedHome = options.homeDir.replace(/[\\/]+$/, "");
  if (normalizedHome.length === 0 || !options.text.includes(normalizedHome)) {
    return options.text;
  }
  const escaped = _escapeRegExp(normalizedHome);
  const patterns: ReadonlyArray<readonly [RegExp, string | undefined]> = [
    [new RegExp(`"${escaped}(?:([\\\\/][^"\\r\\n]*))?"`, "g"), '"'],
    [new RegExp(`'${escaped}(?:([\\\\/][^'\\r\\n]*))?'`, "g"), "'"],
    [
      new RegExp(
        `${escaped}(?:([\\\\/](?:${UNQUOTED_SUBPATH_NONEMPTY})?)|(?=$|[\\s"':;,)\\]}|]))`,
        "g",
      ),
      undefined,
    ],
  ];
  return patterns.reduce((current, [pattern, quote]) => {
    return current.replace(pattern, (_m, subpath: string | undefined) => {
      return _formatHomeRedaction({ quote, subpath });
    });
  }, options.text);
}

function _redactCredentials(text: string): string {
  return text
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
}

function _redactNonRepoPrivatePaths(
  options: Readonly<{ text: string; homeDir: string }>,
): string {
  const withActiveHome = _redactActiveHomePath(options);
  const withGenericHomes = GENERIC_HOME_PATTERNS.reduce(
    (current, [pattern, quote]) => {
      return current.replace(pattern, (_m, subpath: string | undefined) => {
        return _formatHomeRedaction({ quote, subpath });
      });
    },
    withActiveHome,
  );
  return MOUNT_PATH_REPLACEMENTS.reduce((current, [pattern, replacement]) => {
    return current.replace(pattern, replacement);
  }, withGenericHomes);
}

/**
 * Strips credentials, tokens, headers, multiline and literal SQL statements,
 * and private home or mounted paths from driver diagnostics while preserving
 * repo-relative paths and readable crash or UI messages.
 *
 * Defaults `repoRoot` to the repository root so callers omitting `repoRoot`
 * retain `<repo>/...` paths in errors and evidence logs.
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
  const activeRepoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const withRepoNormalized = _redactRepoRootPath({
    text,
    repoRoot: activeRepoRoot,
  });
  const withSecretsRedacted = _redactCredentials(withRepoNormalized);
  const withSqlRedacted = redactSqlStatements(withSecretsRedacted);
  const withPathsRedacted = _redactNonRepoPrivatePaths({
    text: withSqlRedacted,
    homeDir: activeHome,
  });
  return _redactLiteralValues({
    text: withPathsRedacted,
    values: options.extraRedactions ?? [],
    replacement: "[REDACTED]",
  });
}

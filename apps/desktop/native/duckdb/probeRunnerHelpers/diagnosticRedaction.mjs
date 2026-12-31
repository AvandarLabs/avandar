/**
 * Diagnostic path redaction and CLI path-argument extraction helpers for
 * native DuckDB build, verification, and relink CLIs.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CLI_PATH_FLAGS = [
  "--kit",
  "--cache-dir",
  "--out",
  "--geos",
  "--inspect",
  "--reference",
];

function _escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _tryRealpath(resolvedPath) {
  if (!fs.existsSync(resolvedPath)) {
    return undefined;
  }
  try {
    return fs.realpathSync(resolvedPath);
  } catch {
    // Ignore transient paths that disappear before redaction.
    return undefined;
  }
}

function _collectRedactedPathVariants(redactedPaths) {
  const seeds = [os.homedir(), ...redactedPaths].filter(
    (entry) => typeof entry === "string" && entry.length > 0,
  );

  const variants = seeds.flatMap((entry) => {
    const resolved = path.resolve(entry);
    const items = [
      path.isAbsolute(entry) ? entry : undefined,
      resolved,
      _tryRealpath(resolved),
    ].filter(Boolean);

    return items.flatMap((candidate) => {
      const normalized = candidate.replace(/\/+$/, "");
      if (normalized.length === 0) {
        return [];
      }
      if (normalized.startsWith("/private/")) {
        return [normalized, normalized.slice("/private".length)];
      }
      if (normalized.startsWith("/tmp") || normalized.startsWith("/var")) {
        return [normalized, `/private${normalized}`];
      }
      return [normalized];
    });
  });

  return [...new Set(variants)].sort(
    (left, right) => right.length - left.length,
  );
}

/**
 * Redacts private host paths (home directory, supplied scratch/worktree paths,
 * `/Users/...`, `/Volumes/...`, `/tmp/...`, `/var/folders/...`) and SQL
 * excerpts from diagnostic strings before returning or printing output.
 */
export function sanitizeDiagnosticText(text, redactedPaths = []) {
  if (typeof text !== "string" || text.length === 0) {
    return "";
  }

  const variants = _collectRedactedPathVariants(redactedPaths);
  const withoutExplicitPaths = variants.reduce((current, variant) => {
    const pattern = new RegExp(
      `${_escapeRegExp(variant)}(?:/[^\\n\\r\\t"'\`,;:)]*)?`,
      "g",
    );
    return current.replace(pattern, "<redacted-path>");
  }, text);

  return withoutExplicitPaths
    .replace(
      /\/Users\/[^/\n\r\t"'`,;:)]+(?:\/[^\n\r\t"'`,;:)]*)?/g,
      "<redacted-path>",
    )
    .replace(/\/Volumes\/[^\n\r\t"'`,;:)]+/g, "<redacted-path>")
    .replace(
      /\/(?:private\/)?var\/folders\/[^\n\r\t"'`,;:)]+/g,
      "<redacted-path>",
    )
    .replace(/\/(?:private\/)?tmp\/[^\n\r\t"'`,;:)]+/g, "<redacted-path>")
    .replace(/LINE \d+:[\s\S]*/g, "[redacted sql]")
    .replace(/\b(?:SELECT|INSTALL|LOAD|COPY|SET)\s+[^\n]*/g, "[redacted sql]")
    .replace(/\bread_parquet\b[^\n]*/gi, "[redacted sql]");
}

/**
 * Recursively redacts private host paths and SQL excerpts from strings inside
 * a diagnostic payload so CLI JSON output cannot disclose filesystem paths.
 */
export function makeSafeDiagnosticValue(value, redactedPaths = []) {
  if (typeof value === "string") {
    return sanitizeDiagnosticText(value, redactedPaths);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => makeSafeDiagnosticValue(entry, redactedPaths));
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        makeSafeDiagnosticValue(entry, redactedPaths),
      ]),
    );
  }
  return value;
}

function _collectCliPathTokens(argv) {
  return argv.reduce(
    (state, token) => {
      if (typeof token !== "string") {
        return { pending: undefined, tokens: state.tokens };
      }
      if (state.pending === "--compare-1") {
        return { pending: "--compare-2", tokens: [...state.tokens, token] };
      }
      if (state.pending === "--compare-2" || state.pending) {
        return { pending: undefined, tokens: [...state.tokens, token] };
      }
      if (token === "--compare") {
        return { pending: "--compare-1", tokens: state.tokens };
      }
      if (CLI_PATH_FLAGS.includes(token)) {
        return { pending: token, tokens: state.tokens };
      }
      const matchedPrefix = CLI_PATH_FLAGS.find((flag) =>
        token.startsWith(`${flag}=`),
      );
      if (matchedPrefix) {
        return {
          pending: undefined,
          tokens: [...state.tokens, token.slice(matchedPrefix.length + 1)],
        };
      }
      return state;
    },
    { pending: undefined, tokens: [] },
  ).tokens;
}

/**
 * Extracts raw, resolved, and parent directory paths from DuckDB CLI path
 * flags (`--kit`, `--cache-dir`, `--out`, `--geos`, `--inspect`,
 * `--reference`, and both `--compare` arguments) for diagnostic redaction.
 */
export function getCliPathsFromArgv(argv) {
  if (!Array.isArray(argv) || argv.length === 0) {
    return [];
  }

  const expanded = _collectCliPathTokens(argv)
    .filter((token) => token.length > 0)
    .flatMap((token) => {
      const resolved = path.resolve(token);
      const parent = path.dirname(resolved);
      return [
        ...(path.isAbsolute(token) ? [token] : []),
        resolved,
        ...(parent !== "/" ? [parent] : []),
      ];
    });

  return [...new Set(expanded)];
}

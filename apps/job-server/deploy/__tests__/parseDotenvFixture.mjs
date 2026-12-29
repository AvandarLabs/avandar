#!/usr/bin/env node
/**
 * Upstream-faithful dotenv parsers matching `flyctl` secrets import and
 * `joho/godotenv` v1.5.1 rules. Used by mock runbook CLIs and encoding tests.
 */
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DOUBLE_ESCAPES = { n: "\n", r: "\r", t: "\t", $: "\\$" };

function _splitKeyValue(rawLine) {
  const trimmed = rawLine.replace(/^[ \t]+/, "");
  if (trimmed.length === 0 || trimmed.startsWith("#")) {
    return undefined;
  }
  const body = trimmed.replace(/^export[ \t]+/, "");
  const eqIdx = body.indexOf("=");
  if (eqIdx <= 0) {
    throw new Error("Invalid dotenv line: missing key=value separator.");
  }
  const key = body.slice(0, eqIdx).trim();
  if (key.length === 0) {
    throw new Error("Invalid dotenv line: empty key.");
  }
  const rawValue = body.slice(eqIdx + 1).replace(/^[ \t]+/, "");
  return { key, rawValue };
}

function _stripUnquotedComment(rawValue) {
  if (rawValue.startsWith("#")) {
    return "";
  }
  const commentMatch = /[ \t]#/.exec(rawValue);
  const beforeComment =
    commentMatch !== null ? rawValue.slice(0, commentMatch.index) : rawValue;
  return beforeComment.replace(/[ \t]+$/, "");
}

function _assertQuotedTrailing({ trailing, key }) {
  const trimmed = trailing.replace(/^[ \t]+/, "");
  if (trimmed.length > 0 && !trimmed.startsWith("#")) {
    throw new Error(
      `Unexpected trailing tokens after quoted value for ${key}.`,
    );
  }
}

function _parseFlySingleQuoted({ rawValue, key }) {
  const closeIdx = rawValue.indexOf("'", 1);
  if (closeIdx < 0) {
    throw new Error(`Unterminated single-quoted value for ${key}.`);
  }
  _assertQuotedTrailing({ trailing: rawValue.slice(closeIdx + 1), key });
  return rawValue.slice(1, closeIdx);
}

function _parseGodotenvSingleQuoted({ rawValue, key }) {
  const inner = rawValue.slice(1);
  let cursor = 0;
  let closeIdx = -1;
  Array.from(inner).forEach((ch) => {
    if (closeIdx < 0 && ch === "'") {
      const priorChar = cursor > 0 ? inner[cursor - 1] : "";
      if (priorChar !== "\\") {
        closeIdx = cursor;
      }
    }
    cursor += ch.length;
  });
  if (closeIdx < 0) {
    throw new Error(`Unterminated single-quoted value for ${key}.`);
  }
  _assertQuotedTrailing({ trailing: inner.slice(closeIdx + 1), key });
  return inner.slice(0, closeIdx);
}

function _parseDoubleQuoted({ rawValue, key }) {
  const state = { escaped: false, closed: false, out: "", trailing: "" };
  Array.from(rawValue.slice(1)).forEach((ch) => {
    if (state.closed) {
      state.trailing += ch;
    } else if (state.escaped) {
      state.escaped = false;
      state.out += DOUBLE_ESCAPES[ch] ?? ch;
    } else if (ch === "\\") {
      state.escaped = true;
    } else if (ch === '"') {
      state.closed = true;
    } else {
      state.out += ch;
    }
  });
  if (!state.closed) {
    throw new Error(`Unterminated double-quoted value for ${key}.`);
  }
  _assertQuotedTrailing({ trailing: state.trailing, key });
  return state.out;
}

function _expandGodotenvVars({ text, env, seen }) {
  return text.replace(
    /(\\)?\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))/g,
    (full, slash, bracedName, bareName) => {
      if (slash === "\\") {
        return full.slice(1);
      }
      const varName = bracedName ?? bareName ?? "";
      if (Object.prototype.hasOwnProperty.call(env, varName)) {
        return String(env[varName] ?? "");
      }
      return seen.get(varName) ?? "";
    },
  );
}

/**
 * Parses dotenv text using upstream `flyctl` secrets import rules. Used by
 * mock `fly` CLIs and dotenv encoding tests.
 */
export function parseFlyDotenv(rawText) {
  const entries = [];
  rawText.split(/\r?\n/).forEach((line) => {
    const pair = _splitKeyValue(line);
    if (pair === undefined) {
      return;
    }
    const { key, rawValue } = pair;
    let decoded;
    if (rawValue.startsWith("'")) {
      decoded = _parseFlySingleQuoted({ rawValue, key });
    } else if (rawValue.startsWith('"')) {
      decoded = _parseDoubleQuoted({ rawValue, key }).replace(/\\\$/g, "$");
    } else {
      decoded = _stripUnquotedComment(rawValue);
    }
    entries.push({ key, value: decoded });
  });
  return entries;
}

/**
 * Parses dotenv text using upstream `joho/godotenv` v1.5.1 rules. Used by
 * mock `supabase` CLIs and dotenv encoding tests.
 */
export function parseGodotenvDotenv(options) {
  const env = options.env ?? process.env;
  const seen = new Map();
  const entries = [];
  options.rawText.split(/\r?\n/).forEach((line) => {
    const pair = _splitKeyValue(line);
    if (pair === undefined) {
      return;
    }
    const { key, rawValue } = pair;
    let decoded;
    if (rawValue.startsWith("'")) {
      decoded = _parseGodotenvSingleQuoted({ rawValue, key });
    } else if (rawValue.startsWith('"')) {
      decoded = _expandGodotenvVars({
        text: _parseDoubleQuoted({ rawValue, key }),
        env,
        seen,
      });
    } else {
      decoded = _expandGodotenvVars({
        text: _stripUnquotedComment(rawValue),
        env,
        seen,
      });
    }
    seen.set(key, decoded);
    entries.push({ key, value: decoded });
  });
  return entries;
}

function _runCli(argv) {
  const [mode, filePath] = argv;
  let entries;
  if (mode === "fly") {
    entries = parseFlyDotenv(readFileSync(0, "utf8"));
  } else if (mode === "godotenv") {
    if (typeof filePath !== "string" || filePath.length === 0) {
      throw new Error("godotenv mode requires a dotenv file path argument.");
    }
    entries = parseGodotenvDotenv({
      rawText: readFileSync(filePath, "utf8"),
      env: process.env,
    });
  } else {
    throw new Error(`Unsupported parser mode: ${String(mode ?? "")}`);
  }
  entries.forEach(({ key, value }) => {
    process.stdout.write(`${key}=${value}\n`);
  });
}

function _isMainModule() {
  if (process.argv[1] === undefined) {
    return false;
  }
  return (
    realpathSync(process.argv[1]) ===
    realpathSync(fileURLToPath(import.meta.url))
  );
}

if (_isMainModule()) {
  try {
    _runCli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

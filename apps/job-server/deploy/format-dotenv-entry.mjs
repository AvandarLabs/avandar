#!/usr/bin/env node
/**
 * Encodes a single `KEY='VALUE'` dotenv line from stdin for Fly and Supabase
 * secret files. Rejects empty, invalid UTF-8, NUL-byte, multiline,
 * single-quoted, or trailing-backslash values without echoing secret bytes.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const KEY_PATTERN = /^[A-Z_][A-Z0-9_]*$/;

function _parseKey(argv) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      key: { type: "string" },
    },
  });
  const key = values.key ?? "";
  if (!KEY_PATTERN.test(key)) {
    throw new Error("--key must match ^[A-Z_][A-Z0-9_]*$.");
  }
  return key;
}

function _readUtf8Stdin(key) {
  try {
    return new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(readFileSync(0));
  } catch {
    throw new Error(`Value for ${key} must be valid UTF-8.`);
  }
}

function _assertSupportedValue({ key, value }) {
  if (value.trim().length === 0) {
    throw new Error(`Value for ${key} must be non-empty.`);
  }
  if (value.includes("\0")) {
    throw new Error(`Value for ${key} cannot contain NUL bytes.`);
  }
  if (value.includes("\n") || value.includes("\r")) {
    throw new Error(`Value for ${key} cannot contain line breaks.`);
  }
  if (value.includes("'")) {
    throw new Error(`Value for ${key} cannot contain single quotes.`);
  }
  if (value.endsWith("\\")) {
    throw new Error(`Value for ${key} cannot end with a backslash.`);
  }
}

function _main() {
  const key = _parseKey(process.argv.slice(2));
  const value = _readUtf8Stdin(key);
  _assertSupportedValue({ key, value });
  process.stdout.write(`${key}='${value}'\n`);
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

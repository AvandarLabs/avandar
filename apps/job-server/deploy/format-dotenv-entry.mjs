#!/usr/bin/env node
/**
 * Encodes a single `KEY='VALUE'` dotenv line from stdin for Fly and Supabase
 * secret files. Rejects empty, multiline, single-quoted, or trailing-backslash
 * values without echoing any secret bytes to stdout or stderr.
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

function _assertSupportedValue({ key, value }) {
  if (value.trim().length === 0) {
    throw new Error(`Value for ${key} must be non-empty.`);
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
  const value = readFileSync(0, "utf8");
  _assertSupportedValue({ key, value });
  process.stdout.write(`${key}='${value}'\n`);
}

try {
  _main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

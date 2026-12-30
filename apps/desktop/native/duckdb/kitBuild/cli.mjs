/**
 * CLI argument parsing and runner for `apps/desktop/native/duckdb/build.mjs`.
 */
import {
  getCliPathsFromArgv,
  sanitizeDiagnosticText,
} from "../probeRunnerHelpers.mjs";
import { SUPPORTED_TARGETS } from "../toolchainHelpers.mjs";
import { buildKit } from "./buildKit.mjs";
import { DEFAULT_CACHE_DIR } from "./constants.mjs";

function _parseCliArgs(argv) {
  const parsed = {
    target: undefined,
    cacheDir: DEFAULT_CACHE_DIR,
    offline: false,
    cacheOnly: false,
    help: false,
  };

  argv.reduce((pendingFlag, token) => {
    if (pendingFlag === "--target") {
      parsed.target = token;
      return undefined;
    }
    if (pendingFlag === "--cache-dir") {
      parsed.cacheDir = token;
      return undefined;
    }
    if (token === "--target" || token === "--cache-dir") {
      return token;
    }
    if (token.startsWith("--target=")) {
      parsed.target = token.slice("--target=".length);
      return undefined;
    }
    if (token.startsWith("--cache-dir=")) {
      parsed.cacheDir = token.slice("--cache-dir=".length);
      return undefined;
    }
    if (token === "--offline") {
      parsed.offline = true;
      return undefined;
    }
    if (token === "--cache-only") {
      parsed.cacheOnly = true;
      return undefined;
    }
    if (token === "--help" || token === "-h") {
      parsed.help = true;
      return undefined;
    }
    throw new Error(`Unknown argument: ${token}`);
  }, undefined);

  return parsed;
}

function _formatUsage() {
  return [
    "Usage: node apps/desktop/native/duckdb/build.mjs --target <triple> [--cache-dir <dir>] [--offline] [--cache-only]",
    "",
    `Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    "Default cache dir: .temp/desktop-duckdb",
    "",
    "Examples:",
    "  Clean build (arm64):",
    "    node apps/desktop/native/duckdb/build.mjs --target aarch64-apple-darwin",
    "  Warm cached lookup (offline):",
    "    node apps/desktop/native/duckdb/build.mjs --target aarch64-apple-darwin --offline",
    "  Cross-target build (x86_64):",
    "    node apps/desktop/native/duckdb/build.mjs --target x86_64-apple-darwin",
    "",
  ].join("\n");
}

/**
 * Executes the native DuckDB kit build CLI and writes either usage help or the
 * validated `kit.json` manifest to stdout, redacting host paths on error.
 *
 * Called by `build.mjs` when invoked directly as a Node script.
 */
export async function runBuildCli(argv = process.argv.slice(2)) {
  try {
    const args = _parseCliArgs(argv);
    if (args.help) {
      process.stdout.write(_formatUsage());
      return;
    }
    if (!args.target) {
      process.stderr.write(_formatUsage());
      process.exitCode = 1;
      return;
    }

    const kit = await buildKit({
      target: args.target,
      cacheDir: args.cacheDir,
      offline: args.offline,
      cacheOnly: args.cacheOnly,
    });
    process.stdout.write(`${JSON.stringify(kit, null, 2)}\n`);
  } catch (error) {
    const message = sanitizeDiagnosticText(
      error?.message ?? String(error),
      getCliPathsFromArgv(argv),
    );
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}

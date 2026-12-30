/**
 * CLI argument parsing and runner for `apps/desktop/native/duckdb/verify.mjs`.
 */
import fs from "node:fs";
import path from "node:path";
import {
  buildKit,
  DEFAULT_CACHE_DIR,
  loadAndValidateKitFromPath,
  SUPPORTED_TARGETS,
} from "../build.mjs";
import {
  getCliPathsFromArgv,
  sanitizeDiagnosticText,
} from "../probeRunnerHelpers.mjs";
import {
  DEFAULT_REFERENCE_PATH,
  getRedactedPathsFromKit,
} from "./constants.mjs";
import { makeSafeProbeReport } from "./reportFormatting.mjs";
import { generateStockReference } from "./stockReference.mjs";
import { verifyKit } from "./verifyKit.mjs";

const VALUE_FLAG_KEYS = {
  "--target": "target",
  "--cache-dir": "cacheDir",
  "--kit": "kitPath",
  "--reference": "referencePath",
  "--out": "outPath",
};

function _parseCliArgs(argv) {
  const parsed = {
    target: undefined,
    cacheDir: DEFAULT_CACHE_DIR,
    kitPath: undefined,
    referencePath: DEFAULT_REFERENCE_PATH,
    outPath: undefined,
    generateReference: false,
    help: false,
  };

  argv.reduce((pendingFlag, token) => {
    if (pendingFlag) {
      parsed[VALUE_FLAG_KEYS[pendingFlag]] = token;
      return undefined;
    }
    if (token in VALUE_FLAG_KEYS) {
      return token;
    }
    const matchedFlag = Object.keys(VALUE_FLAG_KEYS).find((flag) =>
      token.startsWith(`${flag}=`),
    );
    if (matchedFlag) {
      parsed[VALUE_FLAG_KEYS[matchedFlag]] = token.slice(
        matchedFlag.length + 1,
      );
      return undefined;
    }
    if (token === "--generate-reference") {
      parsed.generateReference = true;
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
    "Usage: node apps/desktop/native/duckdb/verify.mjs --target <triple> [--cache-dir <dir>] [--kit <kit.json>] [--reference <file>] [--out <file>]",
    "       node apps/desktop/native/duckdb/verify.mjs --generate-reference [--out <file>]",
    "",
    `Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    "Default cache dir: .temp/desktop-duckdb",
    "",
  ].join("\n");
}

function _writeOutputFile(outPath, formatted) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, formatted, "utf8");
}

/**
 * Executes the native DuckDB kit verification CLI, writing a sanitized JSON
 * verification report (or stock reference fixture) to stdout and optional
 * `--out` file.
 *
 * Called by `verify.mjs` when invoked directly as a Node script.
 */
export async function runVerifyCli(argv = process.argv.slice(2)) {
  try {
    const args = _parseCliArgs(argv);
    if (args.help) {
      process.stdout.write(_formatUsage());
      return;
    }
    if (args.generateReference) {
      const formatted = `${JSON.stringify(await generateStockReference(), null, 2)}\n`;
      if (args.outPath) {
        _writeOutputFile(args.outPath, formatted);
      } else {
        process.stdout.write(formatted);
      }
      return;
    }
    if (!args.target && !args.kitPath) {
      process.stderr.write(_formatUsage());
      process.exitCode = 1;
      return;
    }

    const kit = args.kitPath
      ? loadAndValidateKitFromPath(args.kitPath, {
          expectedTarget: args.target,
        })
      : await buildKit({
          target: args.target,
          cacheDir: args.cacheDir,
          offline: true,
        });

    const report = makeSafeProbeReport(
      await verifyKit(kit, { referencePath: args.referencePath }),
      getRedactedPathsFromKit(kit, [args.kitPath, args.cacheDir, args.outPath]),
    );
    const formatted = `${JSON.stringify(report, null, 2)}\n`;
    if (args.outPath) {
      _writeOutputFile(args.outPath, formatted);
    }
    process.stdout.write(formatted);

    if (!report.ok) {
      process.stderr.write(
        `Verification failed (${report.failureCategory}): ${JSON.stringify(report.failures)}\n`,
      );
      process.exitCode = 1;
    }
  } catch (error) {
    const message = sanitizeDiagnosticText(
      error?.message ?? String(error),
      getCliPathsFromArgv(argv),
    );
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}

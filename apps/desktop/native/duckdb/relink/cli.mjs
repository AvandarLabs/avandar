/**
 * CLI argument parsing and runner for `apps/desktop/native/duckdb/relink.mjs`.
 */
import path from "node:path";
import {
  buildKit,
  DEFAULT_CACHE_DIR,
  loadAndValidateKitFromPath,
  SUPPORTED_TARGETS,
} from "../build.mjs";
import { getCliPathsFromArgv } from "../probeRunnerHelpers.mjs";
import {
  getLinkedGeosFromBinary,
  makeSafeRelinkProvenance,
} from "./binaryProvenance.mjs";
import { compareCleanBuilds } from "./cleanBuildComparison.mjs";
import { relink } from "./relinkProbe.mjs";

const VALUE_FLAG_KEYS = {
  "--target": "target",
  "--kit": "kitPath",
  "--geos": "geosPath",
  "--out": "outPath",
  "--cache-dir": "cacheDir",
  "--inspect": "inspectPath",
};

function _parseCliArgs(argv) {
  const parsed = {
    target: undefined,
    kitPath: undefined,
    geosPath: undefined,
    outPath: undefined,
    cacheDir: DEFAULT_CACHE_DIR,
    inspectPath: undefined,
    comparePaths: [],
    verifyOffline: true,
    help: false,
  };

  argv.reduce((pendingFlag, token) => {
    if (pendingFlag === "--compare-1") {
      parsed.comparePaths.push(token);
      return "--compare-2";
    }
    if (pendingFlag === "--compare-2") {
      parsed.comparePaths.push(token);
      return undefined;
    }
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
    if (token === "--compare") {
      return "--compare-1";
    }
    if (token === "--no-verify") {
      parsed.verifyOffline = false;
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
    "Usage:",
    "  node apps/desktop/native/duckdb/relink.mjs --target <triple> --geos <lib-or-dir> [--out <probe>] [--cache-dir <dir>] [--no-verify]",
    "  node apps/desktop/native/duckdb/relink.mjs --kit <kit.json> [--target <triple>] --geos <lib-or-dir> [--out <probe>] [--no-verify]",
    "  node apps/desktop/native/duckdb/relink.mjs --inspect <relinked-probe>",
    "  node apps/desktop/native/duckdb/relink.mjs --compare <kit-a.json> <kit-b.json> [--target <triple>]",
    "",
    `Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    "",
  ].join("\n");
}

/**
 * Runs the `relink.mjs` command-line workflow for inspecting, comparing, or
 * relinking a DuckDB kit, writing sanitized JSON output to stdout.
 */
export async function runRelinkCli(argv, options = {}) {
  const {
    loadKitFn = loadAndValidateKitFromPath,
    buildKitFn = buildKit,
    relinkFn = relink,
    inspectFn = getLinkedGeosFromBinary,
    writeStdout = (chunk) => {
      process.stdout.write(chunk);
    },
    writeStderr = (chunk) => {
      process.stderr.write(chunk);
    },
  } = options;

  const args = _parseCliArgs(argv);
  if (args.help) {
    writeStdout(_formatUsage());
    return;
  }

  if (args.inspectPath) {
    const provenance = await inspectFn(args.inspectPath);
    writeStdout(`${JSON.stringify(provenance, null, 2)}\n`);
    return;
  }

  if (args.comparePaths.length === 2) {
    const kitA = loadKitFn(args.comparePaths[0], {
      expectedTarget: args.target,
    });
    const kitB = loadKitFn(args.comparePaths[1], {
      expectedTarget: args.target,
    });
    const comparison = compareCleanBuilds(kitA, kitB);
    writeStdout(`${JSON.stringify(comparison, null, 2)}\n`);
    if (!comparison.matches) {
      process.exitCode = 1;
    }
    return;
  }

  if ((!args.target && !args.kitPath) || !args.geosPath) {
    writeStderr(_formatUsage());
    process.exitCode = 1;
    return;
  }

  const kit = args.kitPath
    ? loadKitFn(args.kitPath, { expectedTarget: args.target })
    : await buildKitFn({
        target: args.target,
        cacheDir: args.cacheDir,
        offline: true,
      });

  const rebuiltPath = await relinkFn(kit, args.geosPath, {
    outputPath: args.outPath,
    verifyOffline: args.verifyOffline,
  });
  const provenance = await inspectFn(rebuiltPath);

  const resolvedRebuiltPath = path.resolve(rebuiltPath);
  const absoluteRedactedPaths = [
    ...getCliPathsFromArgv(argv),
    resolvedRebuiltPath,
    path.dirname(resolvedRebuiltPath),
  ];

  const safeOutput = {
    ok: true,
    outputName: path.basename(rebuiltPath),
    outputSpecified: Boolean(args.outPath),
    provenance: makeSafeRelinkProvenance(provenance, absoluteRedactedPaths),
  };
  writeStdout(`${JSON.stringify(safeOutput, null, 2)}\n`);
}

/**
 * Shared sandboxed probe compilation, hardened runtime code signing, external
 * PROJ database validation, and diagnostic redaction helpers for native DuckDB
 * kit build, verification, and relink workflows.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  detectToolchain,
  getTargetConfigFromTarget,
  inspectBinary,
  runProcess,
} from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "ascii");
const SQLITE_FLAGS = [
  "-init",
  "/dev/null",
  "-batch",
  "-readonly",
  "-noheader",
  "-list",
];
const CLI_PATH_FLAGS = [
  "--kit",
  "--cache-dir",
  "--out",
  "--geos",
  "--inspect",
  "--reference",
];

/** Default C++ source file for the standalone DuckDB verification probe. */
export const DEFAULT_PROBE_SOURCE_PATH = path.join(MODULE_DIR, "probe.cpp");

/** Default SQL workload file shared by the probe and reference generator. */
export const DEFAULT_PROBE_SQL_PATH = path.join(MODULE_DIR, "probe.sql");

/** Default macOS Seatbelt profile that blocks network and host cache paths. */
export const DEFAULT_SANDBOX_PROFILE_PATH = path.join(MODULE_DIR, "offline.sb");

/**
 * Host environment variables omitted from the sandboxed probe environment so
 * host extension caches, PROJ paths, proxies, and dyld overrides cannot leak
 * into offline probe execution.
 */
export const UNSET_ENV_KEYS = [
  "DUCKDB_EXTENSION_DIRECTORY",
  "DUCKDB_HOME",
  "XDG_CACHE_HOME",
  "XDG_DATA_HOME",
  "XDG_CONFIG_HOME",
  "PROJ_LIB",
  "PROJ_DEBUG",
  "GDAL_DATA",
  "DYLD_LIBRARY_PATH",
  "DYLD_FALLBACK_LIBRARY_PATH",
  "DYLD_INSERT_LIBRARIES",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
];

function _roundMs(ms) {
  return Math.round(ms * 1000) / 1000;
}

function _escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function _parseEntitlementsXml(xmlText) {
  const trimmed = xmlText.trim();
  const plistStart = trimmed.indexOf("<?xml");
  if (plistStart === -1) {
    return {};
  }
  const xmlPayload = trimmed.slice(plistStart);
  const jsonText = execFileSync(
    "plutil",
    ["-convert", "json", "-o", "-", "-"],
    {
      input: xmlPayload,
      encoding: "utf8",
    },
  );
  return JSON.parse(jsonText);
}

function _collectRedactedPathVariants(redactedPaths) {
  const seeds = [os.homedir(), ...redactedPaths].filter(
    (entry) => typeof entry === "string" && entry.length > 0,
  );

  const variants = seeds.flatMap((entry) => {
    const resolved = path.resolve(entry);
    const items = path.isAbsolute(entry) ? [entry, resolved] : [resolved];
    if (fs.existsSync(resolved)) {
      try {
        items.push(fs.realpathSync(resolved));
      } catch {
        // Ignore transient paths that disappear before redaction.
      }
    }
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
 * Compiles and links the standalone C++ probe against a native DuckDB kit
 * (including kits whose GEOS archive has been replaced for relinking tests).
 * Returns the binary path, pre-sign size, link timing, architectures, minimum
 * macOS version, and dynamic library inventory.
 */
export async function compileProbe(kit, options = {}) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest object is required to compile probe");
  }

  const targetConfig = getTargetConfigFromTarget(kit.target);
  const {
    probeSourcePath = DEFAULT_PROBE_SOURCE_PATH,
    outputPath,
    extraCompileFlags = [],
  } = options;

  if (!outputPath) {
    throw new Error("outputPath is required when compiling the probe");
  }
  if (!fs.existsSync(probeSourcePath)) {
    throw new Error(`Probe C++ source not found: ${probeSourcePath}`);
  }
  if (
    !kit.includeDir ||
    !fs.existsSync(path.join(kit.includeDir, "duckdb.hpp"))
  ) {
    throw new Error(`Kit includeDir missing duckdb.hpp: ${kit.includeDir}`);
  }
  if (!kit.library || !fs.existsSync(kit.library)) {
    throw new Error(`Kit core library not found: ${kit.library}`);
  }
  if (!Array.isArray(kit.linkFlags) || kit.linkFlags.length === 0) {
    throw new Error("Kit linkFlags must be a non-empty array");
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const toolchain = detectToolchain(kit.sdk?.deploymentTarget ?? "15.0");

  const compileArgs = [
    "-std=c++17",
    "-O2",
    "-arch",
    targetConfig.osxArch,
    `-mmacosx-version-min=${toolchain.deploymentTarget}`,
    "-isysroot",
    toolchain.macosSdkPath,
    `-I${kit.includeDir}`,
    probeSourcePath,
    kit.library,
    ...kit.linkFlags,
    ...extraCompileFlags,
    "-o",
    outputPath,
  ];

  const result = await runProcess(toolchain.cxxPath, compileArgs);
  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to compile probe for ${kit.target} (exit ${result.exitCode}):\n${result.stderr.slice(-4000)}`,
    );
  }

  const inspection = inspectBinary(outputPath);
  return {
    binaryPath: outputPath,
    compileMs: result.durationMs,
    ...inspection,
  };
}

/**
 * Ad-hoc signs a probe binary with hardened runtime enabled, strictly
 * verifies the signature, inspects flags and XML entitlements to confirm
 * library validation stays active, and measures the final post-sign size.
 */
export async function signAndInspectProbe(binaryPath, options = {}) {
  const { entitlementsPath, signRunner = runProcess } = options;
  const start = performance.now();

  const signArgs = ["--force", "--sign", "-", "--options", "runtime"];
  if (entitlementsPath) {
    signArgs.push("--entitlements", entitlementsPath);
  }
  signArgs.push(binaryPath);

  const signRun = await signRunner("codesign", signArgs);
  if (signRun.exitCode !== 0) {
    const signedSize = fs.existsSync(binaryPath)
      ? fs.statSync(binaryPath).size
      : 0;
    return {
      signed: false,
      strictlyVerified: false,
      runtimeFlags: [],
      flagsHex: "",
      hasHardenedRuntime: false,
      signatureType: "",
      runtimeVersion: "",
      entitlements: {},
      validationDisabled: true,
      signedSize,
      codesignMs: _roundMs(performance.now() - start),
      errors: [
        `codesign failed (exit ${signRun.exitCode}): ${signRun.stderr.trim()}`,
      ],
    };
  }

  const signedSize = fs.statSync(binaryPath).size;

  const verifyRun = await signRunner("codesign", [
    "--verify",
    "--strict",
    "--verbose=4",
    binaryPath,
  ]);
  const strictlyVerified = verifyRun.exitCode === 0;

  const detailsRun = await signRunner("codesign", ["-dvv", binaryPath]);
  const detailsText = `${detailsRun.stdout}\n${detailsRun.stderr}`;
  const flagsMatch = detailsText.match(/flags=(0x[0-9a-fA-F]+)\(([^)]*)\)/);
  const flagsHex = flagsMatch?.[1] ?? "";
  const runtimeFlags = flagsMatch?.[2]
    ? flagsMatch[2]
        .split(",")
        .map((token) => token.trim())
        .filter((token) => token.length > 0)
    : [];
  const hasHardenedRuntime = runtimeFlags.includes("runtime");
  const signatureMatch = detailsText.match(/^Signature=(.+)$/m);
  const signatureType = signatureMatch?.[1]?.trim() ?? "";
  const runtimeVersionMatch = detailsText.match(/^Runtime Version=(.+)$/m);
  const runtimeVersion = runtimeVersionMatch?.[1]?.trim() ?? "";

  const entitlementsRun = await signRunner("codesign", [
    "-d",
    "--entitlements",
    "-",
    "--xml",
    binaryPath,
  ]);

  let entitlements = {};
  const errors = [];
  if (!strictlyVerified) {
    errors.push(
      `codesign --verify --strict failed: ${verifyRun.stderr.trim()}`,
    );
  }
  if (!hasHardenedRuntime) {
    errors.push(
      `Hardened runtime flag missing from codesign flags (${flagsHex}: ${runtimeFlags.join(",")})`,
    );
  }

  if (entitlementsRun.exitCode !== 0) {
    errors.push(
      `Failed to inspect entitlements: ${entitlementsRun.stderr.trim()}`,
    );
  } else {
    try {
      entitlements = _parseEntitlementsXml(entitlementsRun.stdout);
    } catch (error) {
      errors.push(`Failed to parse entitlements XML: ${error.message}`);
    }
  }

  const validationDisabled =
    entitlements["com.apple.security.cs.disable-library-validation"] === true;
  if (validationDisabled) {
    errors.push(
      "Entitlement com.apple.security.cs.disable-library-validation must not be enabled",
    );
  }

  return {
    signed: true,
    strictlyVerified,
    runtimeFlags,
    flagsHex,
    hasHardenedRuntime,
    signatureType,
    runtimeVersion,
    entitlements,
    validationDisabled,
    signedSize,
    codesignMs: _roundMs(performance.now() - start),
    errors,
  };
}

/**
 * Constructs an isolated offline probe environment pointing `PROJ_DATA` at an
 * empty directory with `PROJ_NETWORK=OFF` and an isolated empty `HOME` and
 * `TMPDIR`, confirming no host extension or PROJ env vars are inherited.
 */
export function buildOfflineProbeEnv(options) {
  const { homeDir, tmpDir, emptyProjDir } = options;
  const env = {
    HOME: homeDir,
    TMPDIR: tmpDir,
    PROJ_DATA: emptyProjDir,
    PROJ_NETWORK: "OFF",
    PATH: "/usr/bin:/bin",
  };
  const unsetConfirmed = UNSET_ENV_KEYS.every((key) => !(key in env));
  return { env, unsetConfirmed };
}

/**
 * Validates an external kit `share/proj/proj.db` deliverable using read-only
 * SQLite integrity checks (`PRAGMA quick_check`) and verifies that EPSG:4326,
 * EPSG:3857, and EPSG:2263 exist. Returns safe error codes without paths.
 */
export function verifyExternalProjDatabase(projDataDir) {
  if (typeof projDataDir !== "string" || projDataDir.length === 0) {
    return {
      projDbExists: false,
      projDbValidSqlite: false,
      requiredCrsPresent: false,
      projDbBytes: 0,
      errorCode: "missing_proj_dir",
      errorMessage: "Kit projData path is missing",
    };
  }

  const projDbPath = path.join(projDataDir, "proj.db");
  if (!fs.existsSync(projDbPath)) {
    return {
      projDbExists: false,
      projDbValidSqlite: false,
      requiredCrsPresent: false,
      projDbBytes: 0,
      errorCode: "missing_proj_db",
      errorMessage: "Bundled share/proj/proj.db is missing",
    };
  }

  const stat = fs.statSync(projDbPath);
  if (stat.size <= SQLITE_HEADER.length) {
    return {
      projDbExists: true,
      projDbValidSqlite: false,
      requiredCrsPresent: false,
      projDbBytes: stat.size,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage: `Bundled share/proj/proj.db is truncated (${stat.size} bytes)`,
    };
  }

  const fd = fs.openSync(projDbPath, "r");
  const header = Buffer.alloc(SQLITE_HEADER.length);
  try {
    fs.readSync(fd, header, 0, SQLITE_HEADER.length, 0);
  } finally {
    fs.closeSync(fd);
  }

  if (!header.equals(SQLITE_HEADER)) {
    return {
      projDbExists: true,
      projDbValidSqlite: false,
      requiredCrsPresent: false,
      projDbBytes: stat.size,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage:
        "Bundled share/proj/proj.db does not start with a valid SQLite header",
    };
  }

  let quickCheck;
  try {
    quickCheck = execFileSync(
      "/usr/bin/sqlite3",
      [...SQLITE_FLAGS, projDbPath, "PRAGMA quick_check;"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim();
  } catch {
    return {
      projDbExists: true,
      projDbValidSqlite: false,
      requiredCrsPresent: false,
      projDbBytes: stat.size,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage:
        "Bundled share/proj/proj.db failed read-only SQLite integrity check",
    };
  }

  if (quickCheck !== "ok") {
    return {
      projDbExists: true,
      projDbValidSqlite: false,
      requiredCrsPresent: false,
      projDbBytes: stat.size,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage:
        "Bundled share/proj/proj.db failed SQLite PRAGMA quick_check",
    };
  }

  const crsSql = [
    "SELECT CASE WHEN",
    "EXISTS (SELECT 1 FROM geodetic_crs WHERE auth_name = 'EPSG' AND code = '4326')",
    "AND EXISTS (SELECT 1 FROM projected_crs WHERE auth_name = 'EPSG' AND code = '3857')",
    "AND EXISTS (SELECT 1 FROM projected_crs WHERE auth_name = 'EPSG' AND code = '2263')",
    "THEN 1 ELSE 0 END;",
  ].join(" ");

  let crsOutput;
  try {
    crsOutput = execFileSync(
      "/usr/bin/sqlite3",
      [...SQLITE_FLAGS, projDbPath, crsSql],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim();
  } catch {
    return {
      projDbExists: true,
      projDbValidSqlite: true,
      requiredCrsPresent: false,
      projDbBytes: stat.size,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage:
        "Bundled share/proj/proj.db is missing required PROJ CRS tables",
    };
  }

  if (crsOutput !== "1") {
    return {
      projDbExists: true,
      projDbValidSqlite: true,
      requiredCrsPresent: false,
      projDbBytes: stat.size,
      errorCode: "invalid_sqlite_or_crs",
      errorMessage:
        "Bundled share/proj/proj.db is missing required EPSG:4326, EPSG:3857, or EPSG:2263 CRS rows",
    };
  }

  return {
    projDbExists: true,
    projDbValidSqlite: true,
    requiredCrsPresent: true,
    projDbBytes: stat.size,
    errorCode: null,
    errorMessage: "",
  };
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

/**
 * Extracts raw, resolved, and parent directory paths from DuckDB CLI path
 * flags (`--kit`, `--cache-dir`, `--out`, `--geos`, `--inspect`,
 * `--reference`, and both `--compare` arguments) for diagnostic redaction.
 */
export function getCliPathsFromArgv(argv) {
  if (!Array.isArray(argv) || argv.length === 0) {
    return [];
  }

  const rawTokens = [];
  argv.reduce((pending, token) => {
    if (typeof token !== "string") {
      return undefined;
    }
    if (pending === "--compare-1") {
      rawTokens.push(token);
      return "--compare-2";
    }
    if (pending === "--compare-2") {
      rawTokens.push(token);
      return undefined;
    }
    if (pending) {
      rawTokens.push(token);
      return undefined;
    }
    if (token === "--compare") {
      return "--compare-1";
    }
    if (CLI_PATH_FLAGS.includes(token)) {
      return token;
    }
    const matchedPrefix = CLI_PATH_FLAGS.find((flag) =>
      token.startsWith(`${flag}=`),
    );
    if (matchedPrefix) {
      rawTokens.push(token.slice(matchedPrefix.length + 1));
    }
    return undefined;
  }, undefined);

  const expanded = rawTokens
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

/**
 * Executes a signed probe binary inside macOS `sandbox-exec` using
 * `offline.sb`, an isolated empty `HOME` and `TMPDIR`, an empty `PROJ_DATA`
 * directory (to prove embedded PROJ transforms), and a dummy extension path
 * for pre-lockdown path-`LOAD` refusal checks.
 */
export async function runSandboxedProbe(options) {
  const {
    binaryPath,
    executionMode = "native",
    sandboxProfilePath = DEFAULT_SANDBOX_PROFILE_PATH,
    sqlPath = DEFAULT_PROBE_SQL_PATH,
    workDir,
    extraArgs = [],
  } = options;

  const homeDir = path.join(workDir, "empty-home");
  const tmpDir = path.join(workDir, "tmp");
  const emptyProjDir = path.join(workDir, "empty-proj");
  const parquetPath = path.join(workDir, "fixture.parquet");
  const dummyExtPath = path.join(workDir, "dummy.duckdb_extension");

  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(emptyProjDir, { recursive: true });
  fs.writeFileSync(dummyExtPath, "dummy-extension\n", "utf8");

  const envInfo = buildOfflineProbeEnv({
    homeDir,
    tmpDir,
    emptyProjDir,
  });

  const sandboxArgs = ["-f", sandboxProfilePath];
  if (executionMode === "rosetta-x86_64") {
    sandboxArgs.push("arch", "-x86_64");
  }
  sandboxArgs.push(
    binaryPath,
    "--sql",
    sqlPath,
    "--parquet",
    parquetPath,
    "--dummy-ext",
    dummyExtPath,
    ...extraArgs,
  );

  const runResult = await runProcess("sandbox-exec", sandboxArgs, {
    cwd: workDir,
    env: envInfo.env,
  });

  return {
    runResult,
    envInfo,
  };
}

import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  buildKit,
  DEFAULT_CACHE_DIR,
  DUCKDB_VERSION,
  REQUIRED_EXTENSIONS,
  SUPPORTED_TARGETS,
} from "./build.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

/** Default C++ source file for the standalone DuckDB verification probe. */
export const DEFAULT_PROBE_SOURCE_PATH = path.join(MODULE_DIR, "probe.cpp");

/** Default SQL workload file shared by the probe and reference generator. */
export const DEFAULT_PROBE_SQL_PATH = path.join(MODULE_DIR, "probe.sql");

/** Default macOS Seatbelt profile that blocks network and host cache paths. */
export const DEFAULT_SANDBOX_PROFILE_PATH = path.join(MODULE_DIR, "offline.sb");

/** Default committed reference fixture captured from stock DuckDB 1.5.5. */
export const DEFAULT_REFERENCE_PATH = path.join(
  MODULE_DIR,
  "reference-1.5.5.json",
);

/** Default numeric comparison tolerances against stock DuckDB 1.5.5. */
export const DEFAULT_TOLERANCES = {
  x: 1e-6,
  y: 1e-6,
  projectedCrsX: 1e-3,
  projectedCrsY: 1e-3,
  bufferArea: 1e-6,
};

const TARGET_ARCH_MAP = {
  "aarch64-apple-darwin": "arm64",
  "x86_64-apple-darwin": "x86_64",
};

const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "ascii");

const UNSIGNED_DYLD_PATTERNS = [
  /code signature .* not valid for use in process/i,
  /mapped file has no cdhash/i,
  /completely unsigned/i,
  /different team ids/i,
  /library load disallowed by system policy/i,
  /library validation/i,
  /not valid for use in process/i,
  /code signature invalid/i,
  /\bamfi\b/i,
  /\bcs_kill\b/i,
];

const SANDBOX_FAILURE_PATTERNS = [
  /sandbox-exec:/i,
  /sandbox_apply/i,
  /sandbox profile/i,
];

const UNSET_ENV_KEYS = [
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

function _sha256File(filePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

function _roundMs(ms) {
  return Math.round(ms * 1000) / 1000;
}

function _runProcess(command, args, options = {}) {
  const { cwd, env } = options;
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const child = spawn(command, args, {
      cwd,
      env: env ?? process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const stdoutChunks = [];
    const stderrChunks = [];

    child.stdout.on("data", (chunk) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk);
    });
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (exitCode, signal) => {
      resolve({
        exitCode,
        signal,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        durationMs: _roundMs(performance.now() - start),
      });
    });
  });
}

function _detectHostToolchain(deploymentTarget) {
  const cxxPath = execFileSync("xcrun", ["--find", "clang++"], {
    encoding: "utf8",
  }).trim();
  const macosSdkPath = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();
  return {
    cxxPath,
    macosSdkPath,
    deploymentTarget: deploymentTarget ?? "15.0",
  };
}

function _inspectBinary(binaryPath) {
  const size = fs.statSync(binaryPath).size;
  const otoolL = execFileSync("otool", ["-L", binaryPath], {
    encoding: "utf8",
  });
  const linkedDylibs = otoolL
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((entry) => entry && entry.length > 0);

  const nonSystemDylibs = linkedDylibs.filter(
    (dylib) =>
      !dylib.startsWith("/usr/lib/") &&
      !dylib.startsWith("/System/Library/Frameworks/"),
  );

  const otoolLoad = execFileSync("otool", ["-l", binaryPath], {
    encoding: "utf8",
  });
  const minosMatch = otoolLoad.match(/minos\s+([0-9.]+)/);
  const archs = execFileSync("lipo", ["-archs", binaryPath], {
    encoding: "utf8",
  })
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  return {
    size,
    linkedDylibs,
    nonSystemDylibs,
    minos: minosMatch?.[1] ?? "",
    archs,
  };
}

async function _inspectNonSystemDylibSignatures(nonSystemDylibs) {
  return Promise.all(
    nonSystemDylibs.map(async (dylibPath) => {
      if (!fs.existsSync(dylibPath)) {
        return {
          path: dylibPath,
          signed: false,
          error: `Linked non-system dylib not found on disk: ${dylibPath}`,
        };
      }
      const verify = await _runProcess("codesign", [
        "--verify",
        "--strict",
        dylibPath,
      ]);
      if (verify.exitCode === 0) {
        return { path: dylibPath, signed: true, error: "" };
      }
      return {
        path: dylibPath,
        signed: false,
        error: `${verify.stdout}${verify.stderr}`.trim(),
      };
    }),
  );
}

function _inspectProjDataDir(projDataDir) {
  const result = {
    path: projDataDir ?? "",
    projDbExists: false,
    projDbValidSqlite: false,
    projDbBytes: 0,
    projVersion: "",
    projCompiledVersion: "",
    offlineTransformVerified: false,
    error: "",
  };

  if (typeof projDataDir !== "string" || projDataDir.length === 0) {
    result.error = "Kit projData path is missing";
    return result;
  }

  const projDbPath = path.join(projDataDir, "proj.db");
  if (!fs.existsSync(projDbPath)) {
    result.error = `Missing bundled proj.db in ${projDataDir}`;
    return result;
  }
  result.projDbExists = true;

  const stat = fs.statSync(projDbPath);
  result.projDbBytes = stat.size;
  if (stat.size <= SQLITE_HEADER.length) {
    result.error = `Bundled proj.db is truncated (${stat.size} bytes)`;
    return result;
  }

  const fd = fs.openSync(projDbPath, "r");
  const header = Buffer.alloc(SQLITE_HEADER.length);
  try {
    fs.readSync(fd, header, 0, SQLITE_HEADER.length, 0);
  } finally {
    fs.closeSync(fd);
  }

  if (!header.equals(SQLITE_HEADER)) {
    result.error = `Bundled proj.db does not start with a valid SQLite header: ${projDbPath}`;
    return result;
  }
  result.projDbValidSqlite = true;
  return result;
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

function _buildOfflineProbeEnv(options) {
  const { homeDir, tmpDir, projData } = options;
  const env = {
    HOME: homeDir,
    TMPDIR: tmpDir,
    PROJ_DATA: projData,
    PROJ_NETWORK: "OFF",
    PATH: "/usr/bin:/bin",
  };
  const unsetConfirmed = UNSET_ENV_KEYS.every((key) => !(key in env));
  return { env, unsetConfirmed };
}

function _compareNumber(actual, reference, tolerance) {
  const validActual = typeof actual === "number" && Number.isFinite(actual);
  const validRef = typeof reference === "number" && Number.isFinite(reference);
  if (!validActual || !validRef) {
    return {
      actual,
      reference,
      absDiff: Number.POSITIVE_INFINITY,
      tolerance,
      withinTolerance: false,
    };
  }
  const absDiff = Math.abs(actual - reference);
  return {
    actual,
    reference,
    absDiff,
    tolerance,
    withinTolerance: absDiff <= tolerance,
  };
}

function _arraysEqual(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) {
    return false;
  }
  if (left.length !== right.length) {
    return false;
  }
  return left.every((item, index) => item === right[index]);
}

function _jsonRowsEqual(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) {
    return false;
  }
  if (left.length !== right.length) {
    return false;
  }
  return left.every((row, index) => {
    const other = right[index];
    return (
      other &&
      row.id === other.id &&
      row.category === other.category &&
      row.weight === other.weight &&
      row.flag === other.flag
    );
  });
}

function _monthBreakdownEqual(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) {
    return false;
  }
  if (left.length !== right.length) {
    return false;
  }
  return left.every((entry, index) => {
    const other = right[index];
    return other && entry.month === other.month && entry.count === other.count;
  });
}

function _pickFailureCategory(failures) {
  if (failures.unsignedDependency.length > 0) {
    return "unsigned_dependency";
  }
  if (failures.codesign.length > 0) {
    return "codesign";
  }
  if (failures.projData.length > 0) {
    return "proj_data";
  }
  if (failures.sandbox.length > 0) {
    return "sandbox";
  }
  if (failures.denialBypass.length > 0) {
    return "denial_bypass";
  }
  if (failures.calculation.length > 0) {
    return "calculation";
  }
  return null;
}

function _emptyDenials(sandboxProfilePath) {
  return {
    networkSandboxApplied: false,
    sandboxProfile: path.basename(sandboxProfilePath),
    freshHomeUsed: false,
    extensionCacheUnset: false,
    configLockDenied: false,
    configLockError: "",
    externalAccessDenied: false,
    externalAccessError: "",
    unselectedExtensions: {
      excel: {
        installDenied: false,
        installError: "",
        loadDenied: false,
        loadError: "",
      },
      httpfs: {
        installDenied: false,
        installError: "",
        loadDenied: false,
        loadError: "",
      },
    },
    unsignedDependencyErrors: [],
  };
}

/**
 * Splits a marked SQL workload file into named query blocks keyed by each
 * `-- @query <name>` marker. Used by both the stock reference generator and
 * verification tests so the probe and baseline execute identical SQL.
 */
export function parseSqlQueries(sqlText) {
  const marker = "-- @query ";
  const lines = sqlText.split(/\r?\n/);

  const state = lines.reduce(
    (acc, line) => {
      if (line.startsWith(marker)) {
        const nextName = line.slice(marker.length).trim();
        return {
          currentName: nextName,
          blocks: { ...acc.blocks, [nextName]: [] },
        };
      }
      if (acc.currentName) {
        return {
          currentName: acc.currentName,
          blocks: {
            ...acc.blocks,
            [acc.currentName]: [...acc.blocks[acc.currentName], line],
          },
        };
      }
      return acc;
    },
    { currentName: null, blocks: {} },
  );

  return Object.fromEntries(
    Object.entries(state.blocks).map(([name, bodyLines]) => [
      name,
      bodyLines.join("\n").trim(),
    ]),
  );
}

/**
 * Runs the SQL verification workload against stock DuckDB 1.5.5 via
 * `@duckdb/node-api` and returns normalized reference rows for offline
 * comparison. Call before network isolation when regenerating the fixture.
 */
export async function generateStockReference(options = {}) {
  const { sqlPath = DEFAULT_PROBE_SQL_PATH } = options;
  const sqlText = fs.readFileSync(sqlPath, "utf8");
  const queries = parseSqlQueries(sqlText);
  const { DuckDBInstance } = await import("@duckdb/node-api");

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-stock-ref-"));
  const parquetPath = path.join(tempDir, "fixture.parquet");

  try {
    const instance = await DuckDBInstance.create(":memory:");
    const connection = await instance.connect();
    await connection.run("LOAD spatial");

    const createSql = queries.create_parquet_fixture.replaceAll(
      "__PARQUET_PATH__",
      parquetPath,
    );
    const loadSql = queries.load_parquet_fixture.replaceAll(
      "__PARQUET_PATH__",
      parquetPath,
    );
    await connection.run(createSql);
    await connection.run(loadSql);

    const versionRes = await connection.runAndReadAll("SELECT version()");
    const duckdbVersion = String(versionRes.getRows()[0][0]);

    const jsonRes = await connection.runAndReadAll(queries.json_extract_rows);
    const jsonRows = jsonRes.getRows().map((row) => ({
      id: Number(row[0]),
      category: String(row[1]),
      weight: Number(row[2]),
      flag: Boolean(row[3]),
    }));

    const monthRes = await connection.runAndReadAll(queries.month_counts_ny);
    const monthBreakdown = monthRes.getRows().map((row) => ({
      month: String(row[0]),
      count: Number(row[1]),
    }));
    const monthCounts = monthBreakdown.map((entry) => entry.count);

    const transformRes = await connection.runAndReadAll(
      queries.transform_point,
    );
    const [xRaw, yRaw] = transformRes.getRows()[0];

    const crsRes = await connection.runAndReadAll(
      queries.transform_projected_crs,
    );
    const [crsXRaw, crsYRaw] = crsRes.getRows()[0];

    const intersectRes = await connection.runAndReadAll(
      queries.polygon_intersects,
    );
    const [overlappingRaw, disjointRaw] = intersectRes.getRows()[0];

    const bufferRes = await connection.runAndReadAll(queries.buffer_area);
    const bufferArea = Number(bufferRes.getRows()[0][0]);

    const projMetaRes = await connection.runAndReadAll(queries.proj_metadata);
    const [projVersionRaw, projCompiledRaw] = projMetaRes.getRows()[0];

    return {
      duckdbVersion,
      generatedWith: `@duckdb/node-api ${DUCKDB_VERSION}`,
      sqlSha256: _sha256File(sqlPath),
      tolerances: { ...DEFAULT_TOLERANCES },
      jsonRows,
      monthCounts,
      monthBreakdown,
      x: Number(xRaw),
      y: Number(yRaw),
      projectedCrsPoint: {
        x: Number(crsXRaw),
        y: Number(crsYRaw),
      },
      intersects: Boolean(overlappingRaw),
      disjointIntersects: Boolean(disjointRaw),
      bufferArea,
      projVersion: String(projVersionRaw),
      projCompiledVersion: String(projCompiledRaw),
    };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Compiles and links the standalone C++ probe against a native DuckDB kit
 * (including kits whose GEOS library has been replaced for relinking tests).
 *
 * Returns the binary path, size, link timing, Mach-O architectures, minimum
 * macOS deployment version, and `otool -L` dynamic library inventory.
 */
export async function compileProbe(kit, options = {}) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest object is required to compile probe");
  }

  const osxArch = TARGET_ARCH_MAP[kit.target];
  if (!osxArch) {
    throw new Error(
      `Unsupported target '${kit.target}'. Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    );
  }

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
  const toolchain = _detectHostToolchain(kit.sdk?.deploymentTarget);

  const compileArgs = [
    "-std=c++17",
    "-O2",
    "-arch",
    osxArch,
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

  const result = await _runProcess(toolchain.cxxPath, compileArgs);
  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to compile probe for ${kit.target} (exit ${result.exitCode}):\n${result.stderr.slice(-4000)}`,
    );
  }

  const inspection = _inspectBinary(outputPath);
  return {
    binaryPath: outputPath,
    compileMs: result.durationMs,
    ...inspection,
  };
}

/**
 * Ad-hoc signs a probe binary with hardened runtime enabled, strictly
 * verifies the signature, and inspects flags and XML entitlements to confirm
 * library validation remains active.
 */
export async function signAndInspectProbe(binaryPath, options = {}) {
  const { entitlementsPath } = options;
  const start = performance.now();

  const signArgs = ["--force", "--sign", "-", "--options", "runtime"];
  if (entitlementsPath) {
    signArgs.push("--entitlements", entitlementsPath);
  }
  signArgs.push(binaryPath);

  const signRun = await _runProcess("codesign", signArgs);
  if (signRun.exitCode !== 0) {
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
      codesignMs: _roundMs(performance.now() - start),
      errors: [
        `codesign failed (exit ${signRun.exitCode}): ${signRun.stderr.trim()}`,
      ],
    };
  }

  const verifyRun = await _runProcess("codesign", [
    "--verify",
    "--strict",
    "--verbose=4",
    binaryPath,
  ]);
  const strictlyVerified = verifyRun.exitCode === 0;

  const detailsRun = await _runProcess("codesign", ["-dvv", binaryPath]);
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

  const entitlementsRun = await _runProcess("codesign", [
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
    codesignMs: _roundMs(performance.now() - start),
    errors,
  };
}

/**
 * Classifies a failed probe execution so unsigned dependency load failures
 * under hardened runtime are reported distinctly from SQL or numeric
 * calculation failures.
 */
export function classifyProbeFailure(failureInput) {
  const {
    exitCode = null,
    signal = null,
    stdout = "",
    stderr = "",
    nonSystemDylibSignatures = [],
  } = failureInput ?? {};

  const combined = `${stderr}\n${stdout}`.trim();
  const unsignedDylibs = nonSystemDylibSignatures.filter(
    (entry) => !entry.signed,
  );

  const matchesUnsignedPattern = UNSIGNED_DYLD_PATTERNS.some((pattern) =>
    pattern.test(combined),
  );
  const dyldUnsignedAbort =
    (signal === "SIGABRT" || signal === "SIGKILL") &&
    (/dyld|Library not loaded/i.test(combined) || unsignedDylibs.length > 0);

  if (matchesUnsignedPattern || dyldUnsignedAbort) {
    const unsignedDetails = unsignedDylibs
      .map((entry) => `${entry.path}: ${entry.error || "unsigned"}`)
      .join("; ");
    const reason =
      combined.length > 0
        ? combined
        : `Process terminated by ${signal ?? `exit ${exitCode}`} with unsigned dependency (${unsignedDetails})`;
    return {
      category: "unsigned_dependency",
      reason,
      unsignedDylibs: unsignedDylibs.map((entry) => entry.path),
    };
  }

  if (exitCode === 10 || /PROJ_DATA_ERROR:/i.test(combined)) {
    return {
      category: "proj_data",
      reason: combined || `Probe exited with PROJ_DATA failure (${exitCode})`,
      unsignedDylibs: [],
    };
  }

  if (SANDBOX_FAILURE_PATTERNS.some((pattern) => pattern.test(combined))) {
    return {
      category: "sandbox",
      reason: combined,
      unsignedDylibs: [],
    };
  }

  return {
    category: "calculation",
    reason:
      combined ||
      `Probe failed with exitCode=${String(exitCode)} signal=${String(signal)}`,
    unsignedDylibs: [],
  };
}

/**
 * Verifies a native DuckDB kit by compiling the standalone C++ probe, signing
 * it locally with hardened runtime and intact library validation, executing it
 * inside an empty-HOME no-network sandbox (natively on arm64 and via Rosetta
 * for x86_64), and comparing normalized results against stock DuckDB 1.5.5.
 */
export async function verifyKit(kit, options = {}) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest object is required");
  }
  const osxArch = TARGET_ARCH_MAP[kit.target];
  if (!osxArch) {
    throw new Error(
      `Unsupported target '${kit.target}'. Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    );
  }

  const totalStart = performance.now();
  const {
    referencePath = DEFAULT_REFERENCE_PATH,
    referenceOverride,
    probeSourcePath = DEFAULT_PROBE_SOURCE_PATH,
    sqlPath = DEFAULT_PROBE_SQL_PATH,
    sandboxProfilePath = DEFAULT_SANDBOX_PROFILE_PATH,
    entitlementsPath,
    probeBinaryOverride,
    extraCompileFlags = [],
    keepWorkDir = false,
  } = options;

  const executionMode =
    kit.target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";

  const failures = {
    unsignedDependency: [],
    calculation: [],
    codesign: [],
    sandbox: [],
    denialBypass: [],
    projData: [],
  };

  const staticArchives = [
    ...(kit.library ? [path.basename(kit.library)] : []),
    ...(Array.isArray(kit.linkFlags)
      ? kit.linkFlags
          .filter((flag) => typeof flag === "string" && flag.endsWith(".a"))
          .map((flag) => path.basename(flag))
      : []),
  ];

  const projPrecheck = _inspectProjDataDir(kit.projData);
  if (!projPrecheck.projDbValidSqlite) {
    failures.projData.push(projPrecheck.error);
    return {
      ok: false,
      target: kit.target,
      executionMode,
      duckdbVersion: "",
      runtimeFlags: [],
      codesign: {
        flagsHex: "",
        hasHardenedRuntime: false,
        strictlyVerified: false,
        signatureType: "",
        runtimeVersion: "",
        entitlements: {},
      },
      validationDisabled: false,
      linkedParts: {
        extensions: [],
        dylibs: [],
        nonSystemDylibs: [],
        staticArchives,
        archs: [],
        minos: "",
      },
      projData: {
        path: projPrecheck.path,
        projDbExists: projPrecheck.projDbExists,
        projDbValidSqlite: projPrecheck.projDbValidSqlite,
        projDbBytes: projPrecheck.projDbBytes,
        projVersion: "",
        projCompiledVersion: "",
        offlineTransformVerified: false,
      },
      monthCounts: [],
      monthBreakdown: [],
      jsonRows: [],
      x: Number.NaN,
      y: Number.NaN,
      projectedCrsPoint: { x: Number.NaN, y: Number.NaN },
      intersects: false,
      disjointIntersects: false,
      bufferArea: Number.NaN,
      numericDifferences: {
        allWithinTolerance: false,
        maxAbsDiff: Number.POSITIVE_INFINITY,
      },
      referenceComparison: {
        referenceDuckdbVersion: "",
        matches: false,
        mismatches: [],
      },
      time: {
        compileMs: 0,
        codesignMs: 0,
        executeMs: 0,
        probeInternalMs: {},
        totalMs: _roundMs(performance.now() - totalStart),
      },
      size: 0,
      denials: _emptyDenials(sandboxProfilePath),
      failureCategory: "proj_data",
      failures,
    };
  }

  if (!fs.existsSync(sandboxProfilePath)) {
    throw new Error(`Offline sandbox profile not found: ${sandboxProfilePath}`);
  }
  if (!fs.existsSync(sqlPath)) {
    throw new Error(`Probe SQL workload not found: ${sqlPath}`);
  }

  const reference =
    referenceOverride ?? JSON.parse(fs.readFileSync(referencePath, "utf8"));
  if (!referenceOverride && reference.sqlSha256) {
    const actualSqlSha = _sha256File(sqlPath);
    if (actualSqlSha !== reference.sqlSha256) {
      throw new Error(
        `Reference fixture SQL digest mismatch: probe.sql (${actualSqlSha}) does not match ${referencePath} (${reference.sqlSha256})`,
      );
    }
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-verify-"));
  const homeDir = path.join(workDir, "empty-home");
  const tmpDir = path.join(workDir, "tmp");
  const parquetPath = path.join(workDir, "fixture.parquet");
  const binaryPath = path.join(workDir, "probe");

  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    let binaryInfo;
    if (probeBinaryOverride) {
      fs.copyFileSync(probeBinaryOverride, binaryPath);
      fs.chmodSync(binaryPath, 0o755);
      binaryInfo = {
        binaryPath,
        compileMs: 0,
        ..._inspectBinary(binaryPath),
      };
    } else {
      binaryInfo = await compileProbe(kit, {
        probeSourcePath,
        outputPath: binaryPath,
        extraCompileFlags,
      });
    }

    const nonSystemDylibSignatures = await _inspectNonSystemDylibSignatures(
      binaryInfo.nonSystemDylibs,
    );

    const signInfo = await signAndInspectProbe(binaryPath, {
      entitlementsPath,
    });
    signInfo.errors.forEach((message) => {
      failures.codesign.push(message);
    });

    const { env: probeEnv, unsetConfirmed } = _buildOfflineProbeEnv({
      homeDir,
      tmpDir,
      projData: kit.projData,
    });

    const sandboxArgs = ["-f", sandboxProfilePath];
    if (executionMode === "rosetta-x86_64") {
      sandboxArgs.push("arch", "-x86_64");
    }
    sandboxArgs.push(binaryPath, "--sql", sqlPath, "--parquet", parquetPath);

    const runResult = await _runProcess("sandbox-exec", sandboxArgs, {
      cwd: workDir,
      env: probeEnv,
    });

    const denials = {
      ..._emptyDenials(sandboxProfilePath),
      networkSandboxApplied: true,
      freshHomeUsed: true,
      extensionCacheUnset: unsetConfirmed,
    };

    const linkedParts = {
      extensions: [],
      dylibs: binaryInfo.linkedDylibs,
      nonSystemDylibs: binaryInfo.nonSystemDylibs,
      staticArchives,
      archs: binaryInfo.archs,
      minos: binaryInfo.minos,
    };

    if (runResult.exitCode !== 0 || runResult.signal !== null) {
      const classified = classifyProbeFailure({
        exitCode: runResult.exitCode,
        signal: runResult.signal,
        stdout: runResult.stdout,
        stderr: runResult.stderr,
        nonSystemDylibSignatures,
      });

      if (classified.category === "unsigned_dependency") {
        failures.unsignedDependency.push(classified.reason);
        denials.unsignedDependencyErrors.push(classified.reason);
      } else if (classified.category === "proj_data") {
        failures.projData.push(classified.reason);
      } else if (classified.category === "sandbox") {
        failures.sandbox.push(classified.reason);
      } else {
        failures.calculation.push(classified.reason);
      }

      return {
        ok: false,
        target: kit.target,
        executionMode,
        duckdbVersion: "",
        runtimeFlags: signInfo.runtimeFlags,
        codesign: {
          flagsHex: signInfo.flagsHex,
          hasHardenedRuntime: signInfo.hasHardenedRuntime,
          strictlyVerified: signInfo.strictlyVerified,
          signatureType: signInfo.signatureType,
          runtimeVersion: signInfo.runtimeVersion,
          entitlements: signInfo.entitlements,
        },
        validationDisabled: signInfo.validationDisabled,
        linkedParts,
        projData: {
          path: projPrecheck.path,
          projDbExists: projPrecheck.projDbExists,
          projDbValidSqlite: projPrecheck.projDbValidSqlite,
          projDbBytes: projPrecheck.projDbBytes,
          projVersion: "",
          projCompiledVersion: "",
          offlineTransformVerified: false,
        },
        monthCounts: [],
        monthBreakdown: [],
        jsonRows: [],
        x: Number.NaN,
        y: Number.NaN,
        projectedCrsPoint: { x: Number.NaN, y: Number.NaN },
        intersects: false,
        disjointIntersects: false,
        bufferArea: Number.NaN,
        numericDifferences: {
          allWithinTolerance: false,
          maxAbsDiff: Number.POSITIVE_INFINITY,
        },
        referenceComparison: {
          referenceDuckdbVersion: reference.duckdbVersion ?? "",
          matches: false,
          mismatches: [],
        },
        time: {
          compileMs: binaryInfo.compileMs,
          codesignMs: signInfo.codesignMs,
          executeMs: runResult.durationMs,
          probeInternalMs: {},
          totalMs: _roundMs(performance.now() - totalStart),
        },
        size: binaryInfo.size,
        denials,
        failureCategory: _pickFailureCategory(failures),
        failures,
      };
    }

    let payload;
    try {
      payload = JSON.parse(runResult.stdout);
    } catch (error) {
      failures.calculation.push(
        `Unable to parse probe JSON output: ${error.message}`,
      );
      return {
        ok: false,
        target: kit.target,
        executionMode,
        duckdbVersion: "",
        runtimeFlags: signInfo.runtimeFlags,
        codesign: {
          flagsHex: signInfo.flagsHex,
          hasHardenedRuntime: signInfo.hasHardenedRuntime,
          strictlyVerified: signInfo.strictlyVerified,
          signatureType: signInfo.signatureType,
          runtimeVersion: signInfo.runtimeVersion,
          entitlements: signInfo.entitlements,
        },
        validationDisabled: signInfo.validationDisabled,
        linkedParts,
        projData: {
          path: projPrecheck.path,
          projDbExists: projPrecheck.projDbExists,
          projDbValidSqlite: projPrecheck.projDbValidSqlite,
          projDbBytes: projPrecheck.projDbBytes,
          projVersion: "",
          projCompiledVersion: "",
          offlineTransformVerified: false,
        },
        monthCounts: [],
        monthBreakdown: [],
        jsonRows: [],
        x: Number.NaN,
        y: Number.NaN,
        projectedCrsPoint: { x: Number.NaN, y: Number.NaN },
        intersects: false,
        disjointIntersects: false,
        bufferArea: Number.NaN,
        numericDifferences: {
          allWithinTolerance: false,
          maxAbsDiff: Number.POSITIVE_INFINITY,
        },
        referenceComparison: {
          referenceDuckdbVersion: reference.duckdbVersion ?? "",
          matches: false,
          mismatches: ["Unparseable probe stdout"],
        },
        time: {
          compileMs: binaryInfo.compileMs,
          codesignMs: signInfo.codesignMs,
          executeMs: runResult.durationMs,
          probeInternalMs: {},
          totalMs: _roundMs(performance.now() - totalStart),
        },
        size: binaryInfo.size,
        denials,
        failureCategory: _pickFailureCategory(failures),
        failures,
      };
    }

    const unsignedNonSystem = nonSystemDylibSignatures.filter(
      (entry) => !entry.signed,
    );
    unsignedNonSystem.forEach((entry) => {
      const detail = `Unsigned non-system dependency linked: ${entry.path} (${entry.error})`;
      failures.unsignedDependency.push(detail);
      denials.unsignedDependencyErrors.push(detail);
    });

    linkedParts.extensions = payload.loadedExtensions ?? [];
    denials.configLockDenied = Boolean(payload.denials?.configLockDenied);
    denials.configLockError = payload.denials?.configLockError ?? "";
    denials.externalAccessDenied = Boolean(
      payload.denials?.externalAccessDenied,
    );
    denials.externalAccessError = payload.denials?.externalAccessError ?? "";
    denials.unselectedExtensions =
      payload.denials?.unselectedExtensions ?? denials.unselectedExtensions;

    if (!denials.configLockDenied) {
      failures.denialBypass.push(
        "Locked DuckDB configuration unexpectedly permitted enable_external_access mutation",
      );
    }
    if (!denials.externalAccessDenied) {
      failures.denialBypass.push(
        "Locked DuckDB session unexpectedly permitted post-lockdown read_parquet",
      );
    }
    ["excel", "httpfs"].forEach((extName) => {
      const entry = denials.unselectedExtensions[extName];
      if (!entry?.installDenied) {
        failures.denialBypass.push(
          `Unselected extension '${extName}' unexpectedly succeeded on INSTALL`,
        );
      }
      if (!entry?.loadDenied) {
        failures.denialBypass.push(
          `Unselected extension '${extName}' unexpectedly succeeded on LOAD`,
        );
      }
    });

    if (!_arraysEqual(linkedParts.extensions, REQUIRED_EXTENSIONS)) {
      failures.calculation.push(
        `Loaded extensions mismatch: expected [${REQUIRED_EXTENSIONS.join(", ")}], got [${linkedParts.extensions.join(", ")}]`,
      );
    }

    const tolerances = {
      ...DEFAULT_TOLERANCES,
      ...(reference.tolerances ?? {}),
    };
    const numericFields = {
      x: _compareNumber(payload.x, reference.x, tolerances.x),
      y: _compareNumber(payload.y, reference.y, tolerances.y),
      projectedCrsX: _compareNumber(
        payload.projectedCrsPoint?.x,
        reference.projectedCrsPoint?.x,
        tolerances.projectedCrsX,
      ),
      projectedCrsY: _compareNumber(
        payload.projectedCrsPoint?.y,
        reference.projectedCrsPoint?.y,
        tolerances.projectedCrsY,
      ),
      bufferArea: _compareNumber(
        payload.bufferArea,
        reference.bufferArea,
        tolerances.bufferArea,
      ),
    };

    const numericValues = Object.values(numericFields);
    const allWithinTolerance = numericValues.every(
      (entry) => entry.withinTolerance,
    );
    const maxAbsDiff = numericValues.reduce(
      (max, entry) => Math.max(max, entry.absDiff),
      0,
    );
    const numericDifferences = {
      ...numericFields,
      maxAbsDiff,
      allWithinTolerance,
    };

    const mismatches = [];
    if (payload.duckdbVersion !== reference.duckdbVersion) {
      mismatches.push(
        `DuckDB version mismatch: expected ${reference.duckdbVersion}, got ${payload.duckdbVersion}`,
      );
    }
    if (!_jsonRowsEqual(payload.jsonRows, reference.jsonRows)) {
      mismatches.push(
        `JSON extraction rows mismatch: expected ${JSON.stringify(reference.jsonRows)}, got ${JSON.stringify(payload.jsonRows)}`,
      );
    }
    if (!_arraysEqual(payload.monthCounts, reference.monthCounts)) {
      mismatches.push(
        `America/New_York month counts mismatch: expected ${JSON.stringify(reference.monthCounts)}, got ${JSON.stringify(payload.monthCounts)}`,
      );
    }
    if (
      !_monthBreakdownEqual(payload.monthBreakdown, reference.monthBreakdown)
    ) {
      mismatches.push(
        `America/New_York month breakdown mismatch: expected ${JSON.stringify(reference.monthBreakdown)}, got ${JSON.stringify(payload.monthBreakdown)}`,
      );
    }
    if (payload.intersects !== reference.intersects) {
      mismatches.push(
        `ST_Intersects mismatch: expected ${reference.intersects}, got ${payload.intersects}`,
      );
    }
    if (payload.disjointIntersects !== reference.disjointIntersects) {
      mismatches.push(
        `Disjoint ST_Intersects mismatch: expected ${reference.disjointIntersects}, got ${payload.disjointIntersects}`,
      );
    }
    Object.entries(numericFields).forEach(([fieldName, entry]) => {
      if (!entry.withinTolerance) {
        mismatches.push(
          `Numeric mismatch for '${fieldName}': actual=${entry.actual}, reference=${entry.reference}, absDiff=${entry.absDiff}, tolerance=${entry.tolerance}`,
        );
      }
    });

    mismatches.forEach((detail) => {
      failures.calculation.push(detail);
    });

    const offlineTransformVerified =
      Boolean(payload.projData?.projDbValidSqlite) &&
      numericFields.x.withinTolerance &&
      numericFields.y.withinTolerance &&
      numericFields.projectedCrsX.withinTolerance &&
      numericFields.projectedCrsY.withinTolerance;

    if (!payload.projData?.projDbValidSqlite) {
      failures.projData.push(
        "Probe process did not confirm readable bundled proj.db inside sandbox",
      );
    }

    const failureCategory = _pickFailureCategory(failures);
    const ok = failureCategory === null;

    return {
      ok,
      target: kit.target,
      executionMode,
      duckdbVersion: payload.duckdbVersion,
      runtimeFlags: signInfo.runtimeFlags,
      codesign: {
        flagsHex: signInfo.flagsHex,
        hasHardenedRuntime: signInfo.hasHardenedRuntime,
        strictlyVerified: signInfo.strictlyVerified,
        signatureType: signInfo.signatureType,
        runtimeVersion: signInfo.runtimeVersion,
        entitlements: signInfo.entitlements,
      },
      validationDisabled: signInfo.validationDisabled,
      linkedParts,
      projData: {
        path: payload.projData?.path ?? projPrecheck.path,
        projDbExists: Boolean(payload.projData?.projDbExists),
        projDbValidSqlite: Boolean(payload.projData?.projDbValidSqlite),
        projDbBytes: payload.projData?.projDbBytes ?? projPrecheck.projDbBytes,
        projVersion: payload.projData?.projVersion ?? "",
        projCompiledVersion: payload.projData?.projCompiledVersion ?? "",
        offlineTransformVerified,
      },
      monthCounts: payload.monthCounts,
      monthBreakdown: payload.monthBreakdown,
      jsonRows: payload.jsonRows,
      x: payload.x,
      y: payload.y,
      projectedCrsPoint: payload.projectedCrsPoint,
      intersects: payload.intersects,
      disjointIntersects: payload.disjointIntersects,
      bufferArea: payload.bufferArea,
      numericDifferences,
      referenceComparison: {
        referenceDuckdbVersion: reference.duckdbVersion,
        matches: mismatches.length === 0,
        mismatches,
      },
      time: {
        compileMs: binaryInfo.compileMs,
        codesignMs: signInfo.codesignMs,
        executeMs: runResult.durationMs,
        probeInternalMs: payload.timingsMs ?? {},
        totalMs: _roundMs(performance.now() - totalStart),
      },
      size: binaryInfo.size,
      denials,
      failureCategory,
      failures,
    };
  } finally {
    if (!keepWorkDir) {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }
}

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
    if (pendingFlag === "--target") {
      parsed.target = token;
      return undefined;
    }
    if (pendingFlag === "--cache-dir") {
      parsed.cacheDir = token;
      return undefined;
    }
    if (pendingFlag === "--kit") {
      parsed.kitPath = token;
      return undefined;
    }
    if (pendingFlag === "--reference") {
      parsed.referencePath = token;
      return undefined;
    }
    if (pendingFlag === "--out") {
      parsed.outPath = token;
      return undefined;
    }
    if (
      token === "--target" ||
      token === "--cache-dir" ||
      token === "--kit" ||
      token === "--reference" ||
      token === "--out"
    ) {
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
    if (token.startsWith("--kit=")) {
      parsed.kitPath = token.slice("--kit=".length);
      return undefined;
    }
    if (token.startsWith("--reference=")) {
      parsed.referencePath = token.slice("--reference=".length);
      return undefined;
    }
    if (token.startsWith("--out=")) {
      parsed.outPath = token.slice("--out=".length);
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

function _loadKitFromPath(kitPath) {
  const resolved = path.resolve(kitPath);
  const manifestPath =
    fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
      ? path.join(resolved, "kit.json")
      : resolved;
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

async function _main() {
  const args = _parseCliArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(_formatUsage());
    return;
  }

  if (args.generateReference) {
    const reference = await generateStockReference();
    const formatted = `${JSON.stringify(reference, null, 2)}\n`;
    if (args.outPath) {
      fs.mkdirSync(path.dirname(path.resolve(args.outPath)), {
        recursive: true,
      });
      fs.writeFileSync(args.outPath, formatted, "utf8");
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
    ? _loadKitFromPath(args.kitPath)
    : await buildKit({
        target: args.target,
        cacheDir: args.cacheDir,
        offline: true,
      });

  if (args.target && kit.target !== args.target) {
    throw new Error(
      `Kit target mismatch: --target is '${args.target}' but kit manifest target is '${kit.target}'`,
    );
  }

  const report = await verifyKit(kit, {
    referencePath: args.referencePath,
  });

  const formatted = `${JSON.stringify(report, null, 2)}\n`;
  if (args.outPath) {
    fs.mkdirSync(path.dirname(path.resolve(args.outPath)), { recursive: true });
    fs.writeFileSync(args.outPath, formatted, "utf8");
  }
  process.stdout.write(formatted);

  if (!report.ok) {
    process.stderr.write(
      `Verification failed (${report.failureCategory}): ${JSON.stringify(report.failures)}\n`,
    );
    process.exitCode = 1;
  }
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  _main().catch((error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`);
    process.exitCode = 1;
  });
}

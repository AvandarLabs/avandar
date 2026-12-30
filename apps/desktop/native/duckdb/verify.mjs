import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  buildKit,
  DEFAULT_CACHE_DIR,
  DUCKDB_VERSION,
  loadAndValidateKitFromPath,
  REQUIRED_EXTENSIONS,
  SUPPORTED_TARGETS,
  validateKit,
} from "./build.mjs";
import {
  compileProbe,
  DEFAULT_PROBE_SOURCE_PATH,
  DEFAULT_PROBE_SQL_PATH,
  DEFAULT_SANDBOX_PROFILE_PATH,
  getCliPathsFromArgv,
  runSandboxedProbe,
  sanitizeDiagnosticText,
  signAndInspectProbe,
  verifyExternalProjDatabase,
} from "./probeRunnerHelpers.mjs";
import {
  getTargetConfigFromTarget,
  inspectBinary,
  runProcess,
  sha256File,
} from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

export {
  compileProbe,
  DEFAULT_PROBE_SOURCE_PATH,
  DEFAULT_PROBE_SQL_PATH,
  DEFAULT_SANDBOX_PROFILE_PATH,
  signAndInspectProbe,
};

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

const ALLOWED_DENIAL_REASON_CODES = new Set([
  "compile_time_disabled",
  "configuration_locked",
  "external_access_disabled",
  "other_error",
  "not_denied",
  "not_tested",
]);

function _roundMs(ms) {
  return Math.round(ms * 1000) / 1000;
}

function _emptyDenialOutcome() {
  return {
    denied: false,
    reasonCode: "not_tested",
  };
}

function _sanitizeDenialOutcome(raw) {
  const code =
    typeof raw?.reasonCode === "string" &&
    ALLOWED_DENIAL_REASON_CODES.has(raw.reasonCode)
      ? raw.reasonCode
      : "other_error";
  return {
    denied: Boolean(raw?.denied),
    reasonCode: code,
  };
}

function _emptyDenials(sandboxProfilePath) {
  return {
    networkSandboxApplied: false,
    sandboxProfile: path.basename(sandboxProfilePath),
    freshHomeUsed: false,
    extensionCacheUnset: false,
    preLockdown: {
      excel: {
        install: _emptyDenialOutcome(),
        load: _emptyDenialOutcome(),
      },
      httpfs: {
        install: _emptyDenialOutcome(),
        load: _emptyDenialOutcome(),
      },
      pathLoad: _emptyDenialOutcome(),
    },
    postLockdown: {
      configLock: _emptyDenialOutcome(),
      externalAccess: _emptyDenialOutcome(),
      excel: {
        install: _emptyDenialOutcome(),
        load: _emptyDenialOutcome(),
      },
      httpfs: {
        install: _emptyDenialOutcome(),
        load: _emptyDenialOutcome(),
      },
    },
    configLockDenied: false,
    externalAccessDenied: false,
    unselectedExtensions: {
      excel: {
        installDenied: false,
        loadDenied: false,
      },
      httpfs: {
        installDenied: false,
        loadDenied: false,
      },
    },
    unsignedDependencyErrors: [],
  };
}

function _emptyFailures() {
  return {
    unsignedDependency: [],
    calculation: [],
    codesign: [],
    sandbox: [],
    denialBypass: [],
    projData: [],
  };
}

function _getStaticArchiveNamesFromKit(kit) {
  return [
    ...(kit.library ? [path.basename(kit.library)] : []),
    ...(Array.isArray(kit.linkFlags)
      ? kit.linkFlags
          .filter((flag) => typeof flag === "string" && flag.endsWith(".a"))
          .map((flag) => path.basename(flag))
      : []),
  ];
}

function _getRedactedPathsFromKit(kit, extraPaths = []) {
  const kitRoot = kit?.library
    ? path.dirname(path.dirname(kit.library))
    : undefined;
  return [kitRoot, kit?.projData, kit?.includeDir, ...extraPaths].filter(
    (entry) => typeof entry === "string" && entry.length > 0,
  );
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
      const verify = await runProcess("codesign", [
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

function _makeFailedProbeReport(baseContext, overrides = {}) {
  const {
    target,
    executionMode,
    sandboxProfilePath,
    staticArchives,
    projPrecheck,
    totalStart,
  } = baseContext;
  const {
    signInfo,
    linkedParts,
    denials,
    failures,
    referenceDuckdbVersion = "",
    mismatches = [],
    compileMs = 0,
    executeMs = 0,
    preSignSize = 0,
    size = 0,
  } = overrides;

  return {
    ok: false,
    target,
    executionMode,
    duckdbVersion: "",
    xlsxDriverRegistered: null,
    runtimeFlags: signInfo?.runtimeFlags ?? [],
    codesign: {
      flagsHex: signInfo?.flagsHex ?? "",
      hasHardenedRuntime: signInfo?.hasHardenedRuntime ?? false,
      strictlyVerified: signInfo?.strictlyVerified ?? false,
      signatureType: signInfo?.signatureType ?? "",
      runtimeVersion: signInfo?.runtimeVersion ?? "",
      entitlements: signInfo?.entitlements ?? {},
    },
    validationDisabled: signInfo?.validationDisabled ?? false,
    linkedParts: linkedParts ?? {
      extensions: [],
      dylibs: [],
      nonSystemDylibs: [],
      staticArchives,
      archs: [],
      minos: "",
    },
    projData: {
      source: "embedded_memvfs",
      externalArchive: "share/proj/proj.db",
      projDbExists: projPrecheck.projDbExists,
      projDbValidSqlite: projPrecheck.projDbValidSqlite,
      requiredCrsPresent: projPrecheck.requiredCrsPresent,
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
      referenceDuckdbVersion,
      matches: false,
      mismatches,
    },
    time: {
      compileMs,
      codesignMs: signInfo?.codesignMs ?? 0,
      executeMs,
      probeInternalMs: {},
      totalMs: _roundMs(performance.now() - totalStart),
    },
    preSignSize,
    size,
    denials: denials ?? _emptyDenials(sandboxProfilePath),
    failureCategory: _pickFailureCategory(failures),
    failures,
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
      sqlSha256: sha256File(sqlPath),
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
 * Strips private host paths, temp paths, and SQL excerpts from a probe
 * verification report while preserving failure categories, denial reason
 * codes, numeric results, and binary metadata.
 */
export function makeSafeProbeReport(report, redactedPaths = []) {
  const cleanText = (value) => sanitizeDiagnosticText(value, redactedPaths);
  const cleanList = (list) =>
    Array.isArray(list) ? list.map((item) => cleanText(item)) : [];

  const rawDenials = report.denials ?? {};
  const pre = rawDenials.preLockdown ?? {};
  const post = rawDenials.postLockdown ?? {};

  const safeDenials = {
    networkSandboxApplied: Boolean(rawDenials.networkSandboxApplied),
    sandboxProfile:
      typeof rawDenials.sandboxProfile === "string"
        ? path.basename(rawDenials.sandboxProfile)
        : "",
    freshHomeUsed: Boolean(rawDenials.freshHomeUsed),
    extensionCacheUnset: Boolean(rawDenials.extensionCacheUnset),
    preLockdown: {
      excel: {
        install: _sanitizeDenialOutcome(pre.excel?.install),
        load: _sanitizeDenialOutcome(pre.excel?.load),
      },
      httpfs: {
        install: _sanitizeDenialOutcome(pre.httpfs?.install),
        load: _sanitizeDenialOutcome(pre.httpfs?.load),
      },
      pathLoad: _sanitizeDenialOutcome(pre.pathLoad),
    },
    postLockdown: {
      configLock: _sanitizeDenialOutcome(post.configLock),
      externalAccess: _sanitizeDenialOutcome(post.externalAccess),
      excel: {
        install: _sanitizeDenialOutcome(post.excel?.install),
        load: _sanitizeDenialOutcome(post.excel?.load),
      },
      httpfs: {
        install: _sanitizeDenialOutcome(post.httpfs?.install),
        load: _sanitizeDenialOutcome(post.httpfs?.load),
      },
    },
    configLockDenied: Boolean(rawDenials.configLockDenied),
    externalAccessDenied: Boolean(rawDenials.externalAccessDenied),
    unselectedExtensions: {
      excel: {
        installDenied: Boolean(
          rawDenials.unselectedExtensions?.excel?.installDenied,
        ),
        loadDenied: Boolean(rawDenials.unselectedExtensions?.excel?.loadDenied),
      },
      httpfs: {
        installDenied: Boolean(
          rawDenials.unselectedExtensions?.httpfs?.installDenied,
        ),
        loadDenied: Boolean(
          rawDenials.unselectedExtensions?.httpfs?.loadDenied,
        ),
      },
    },
    unsignedDependencyErrors: cleanList(rawDenials.unsignedDependencyErrors),
  };

  const rawProj = report.projData ?? {};
  const safeProjData = {
    source: rawProj.source ?? "embedded_memvfs",
    externalArchive: rawProj.externalArchive ?? "share/proj/proj.db",
    projDbExists: Boolean(rawProj.projDbExists),
    projDbValidSqlite: Boolean(rawProj.projDbValidSqlite),
    requiredCrsPresent: Boolean(rawProj.requiredCrsPresent),
    projDbBytes: Number(rawProj.projDbBytes ?? 0),
    projVersion:
      typeof rawProj.projVersion === "string" ? rawProj.projVersion : "",
    projCompiledVersion:
      typeof rawProj.projCompiledVersion === "string"
        ? rawProj.projCompiledVersion
        : "",
    offlineTransformVerified: Boolean(rawProj.offlineTransformVerified),
  };

  const rawFailures = report.failures ?? _emptyFailures();
  const safeFailures = {
    unsignedDependency: cleanList(rawFailures.unsignedDependency),
    calculation: cleanList(rawFailures.calculation),
    codesign: cleanList(rawFailures.codesign),
    sandbox: cleanList(rawFailures.sandbox),
    denialBypass: cleanList(rawFailures.denialBypass),
    projData: cleanList(rawFailures.projData),
  };

  const rawLinked = report.linkedParts ?? {};
  const safeLinkedParts = {
    extensions: Array.isArray(rawLinked.extensions)
      ? [...rawLinked.extensions]
      : [],
    dylibs: cleanList(rawLinked.dylibs),
    nonSystemDylibs: cleanList(rawLinked.nonSystemDylibs),
    staticArchives: Array.isArray(rawLinked.staticArchives)
      ? [...rawLinked.staticArchives]
      : [],
    archs: Array.isArray(rawLinked.archs) ? [...rawLinked.archs] : [],
    minos: typeof rawLinked.minos === "string" ? rawLinked.minos : "",
  };

  const rawRef = report.referenceComparison ?? {
    referenceDuckdbVersion: "",
    matches: false,
    mismatches: [],
  };

  return {
    ...report,
    linkedParts: safeLinkedParts,
    projData: safeProjData,
    referenceComparison: {
      referenceDuckdbVersion: rawRef.referenceDuckdbVersion ?? "",
      matches: Boolean(rawRef.matches),
      mismatches: cleanList(rawRef.mismatches),
    },
    denials: safeDenials,
    failures: safeFailures,
  };
}

/**
 * Signs and executes an already-compiled probe binary against an
 * already-validated base kit inside the offline Seatbelt sandbox, enforcing
 * Mach-O arch/minos/dylib gates, pre-lockdown compile-time extension denials,
 * XLSX absence, post-sign sizing, and output redaction.
 */
export async function runSignedProbeVerification(options) {
  const {
    kit,
    binaryPath,
    compileMs = 0,
    referencePath = DEFAULT_REFERENCE_PATH,
    referenceOverride,
    sqlPath = DEFAULT_PROBE_SQL_PATH,
    sandboxProfilePath = DEFAULT_SANDBOX_PROFILE_PATH,
    entitlementsPath,
    signRunner,
    keepWorkDir = false,
    redactedPaths = [],
    totalStart = performance.now(),
  } = options ?? {};

  if (!kit || typeof kit !== "object") {
    throw new Error("Validated kit manifest object is required");
  }
  const targetConfig = getTargetConfigFromTarget(kit.target);
  const expectedArch = targetConfig.lipoArch;
  const expectedMinos = kit.sdk?.deploymentTarget ?? "15.0";

  const executionMode =
    kit.target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";

  const failures = _emptyFailures();
  const staticArchives = _getStaticArchiveNamesFromKit(kit);
  const baseRedactedPaths = _getRedactedPathsFromKit(kit, [
    ...redactedPaths,
    binaryPath ? path.dirname(binaryPath) : "",
  ]);

  const projPrecheck = verifyExternalProjDatabase(kit.projData);
  const baseContext = {
    target: kit.target,
    executionMode,
    sandboxProfilePath,
    staticArchives,
    projPrecheck,
    totalStart,
  };

  if (!projPrecheck.projDbValidSqlite || !projPrecheck.requiredCrsPresent) {
    failures.projData.push(projPrecheck.errorMessage);
    return makeSafeProbeReport(
      _makeFailedProbeReport(baseContext, { failures }),
      baseRedactedPaths,
    );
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
    const actualSqlSha = sha256File(sqlPath);
    if (actualSqlSha !== reference.sqlSha256) {
      throw new Error(
        `Reference fixture SQL digest mismatch: probe.sql (${actualSqlSha}) does not match ${referencePath} (${reference.sqlSha256})`,
      );
    }
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-verify-"));
  const allRedactedPaths = [...baseRedactedPaths, workDir];
  const stagedBinaryPath = path.join(workDir, "probe");

  try {
    fs.copyFileSync(binaryPath, stagedBinaryPath);
    fs.chmodSync(stagedBinaryPath, 0o755);

    const binaryInfo = inspectBinary(stagedBinaryPath);
    const preSignSize = binaryInfo.size;

    const nonSystemDylibSignatures = await _inspectNonSystemDylibSignatures(
      binaryInfo.nonSystemDylibs,
    );

    if (binaryInfo.archs.length !== 1 || binaryInfo.archs[0] !== expectedArch) {
      failures.codesign.push(
        `Probe architecture mismatch: expected '${expectedArch}', got '${binaryInfo.archs.join(" ")}'`,
      );
    }
    if (binaryInfo.minos !== expectedMinos) {
      failures.codesign.push(
        `Probe minimum macOS version mismatch: expected '${expectedMinos}', got '${binaryInfo.minos || "none"}'`,
      );
    }

    const signInfo = await signAndInspectProbe(stagedBinaryPath, {
      entitlementsPath,
      signRunner,
    });
    const signedSize = signInfo.signedSize;
    signInfo.errors.forEach((message) => {
      failures.codesign.push(message);
    });

    const { runResult, envInfo } = await runSandboxedProbe({
      binaryPath: stagedBinaryPath,
      executionMode,
      sandboxProfilePath,
      sqlPath,
      workDir,
    });

    const denials = {
      ..._emptyDenials(sandboxProfilePath),
      networkSandboxApplied: true,
      freshHomeUsed: true,
      extensionCacheUnset: envInfo.unsetConfirmed,
    };

    const linkedParts = {
      extensions: [],
      dylibs: binaryInfo.linkedDylibs,
      nonSystemDylibs: binaryInfo.nonSystemDylibs,
      staticArchives,
      archs: binaryInfo.archs,
      minos: binaryInfo.minos,
    };

    nonSystemDylibSignatures.forEach((entry) => {
      if (!entry.signed) {
        const detail = `Unsigned non-system dependency linked: ${entry.path} (${entry.error})`;
        failures.unsignedDependency.push(detail);
        denials.unsignedDependencyErrors.push(detail);
      } else {
        failures.codesign.push(
          `Forbidden non-system dynamic library linked: ${entry.path}`,
        );
      }
    });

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

      return makeSafeProbeReport(
        _makeFailedProbeReport(baseContext, {
          signInfo,
          linkedParts,
          denials,
          failures,
          referenceDuckdbVersion: reference.duckdbVersion ?? "",
          compileMs,
          executeMs: runResult.durationMs,
          preSignSize,
          size: signedSize,
        }),
        allRedactedPaths,
      );
    }

    let payload;
    try {
      payload = JSON.parse(runResult.stdout);
    } catch (error) {
      failures.calculation.push(
        `Unable to parse probe JSON output: ${error.message}`,
      );
      return makeSafeProbeReport(
        _makeFailedProbeReport(baseContext, {
          signInfo,
          linkedParts,
          denials,
          failures,
          referenceDuckdbVersion: reference.duckdbVersion ?? "",
          mismatches: ["Unparseable probe stdout"],
          compileMs,
          executeMs: runResult.durationMs,
          preSignSize,
          size: signedSize,
        }),
        allRedactedPaths,
      );
    }

    linkedParts.extensions = payload.loadedExtensions ?? [];

    const pre = payload.denials?.preLockdown ?? {};
    const post = payload.denials?.postLockdown ?? {};

    denials.preLockdown = {
      excel: {
        install: _sanitizeDenialOutcome(pre.excel?.install),
        load: _sanitizeDenialOutcome(pre.excel?.load),
      },
      httpfs: {
        install: _sanitizeDenialOutcome(pre.httpfs?.install),
        load: _sanitizeDenialOutcome(pre.httpfs?.load),
      },
      pathLoad: _sanitizeDenialOutcome(pre.pathLoad),
    };
    denials.postLockdown = {
      configLock: _sanitizeDenialOutcome(post.configLock),
      externalAccess: _sanitizeDenialOutcome(post.externalAccess),
      excel: {
        install: _sanitizeDenialOutcome(post.excel?.install),
        load: _sanitizeDenialOutcome(post.excel?.load),
      },
      httpfs: {
        install: _sanitizeDenialOutcome(post.httpfs?.install),
        load: _sanitizeDenialOutcome(post.httpfs?.load),
      },
    };
    denials.configLockDenied = denials.postLockdown.configLock.denied;
    denials.externalAccessDenied = denials.postLockdown.externalAccess.denied;
    denials.unselectedExtensions = {
      excel: {
        installDenied:
          denials.preLockdown.excel.install.denied &&
          denials.postLockdown.excel.install.denied,
        loadDenied:
          denials.preLockdown.excel.load.denied &&
          denials.postLockdown.excel.load.denied,
      },
      httpfs: {
        installDenied:
          denials.preLockdown.httpfs.install.denied &&
          denials.postLockdown.httpfs.install.denied,
        loadDenied:
          denials.preLockdown.httpfs.load.denied &&
          denials.postLockdown.httpfs.load.denied,
      },
    };

    const requiredPreLockdownChecks = [
      ["excel install", denials.preLockdown.excel.install],
      ["excel load", denials.preLockdown.excel.load],
      ["httpfs install", denials.preLockdown.httpfs.install],
      ["httpfs load", denials.preLockdown.httpfs.load],
      ["path-based extension load", denials.preLockdown.pathLoad],
    ];
    requiredPreLockdownChecks.forEach(([label, outcome]) => {
      if (!outcome.denied || outcome.reasonCode !== "compile_time_disabled") {
        failures.denialBypass.push(
          `Pre-lockdown ${label} refusal must report compile_time_disabled (got denied=${String(outcome.denied)}, reasonCode=${outcome.reasonCode})`,
        );
      }
    });

    if (!denials.postLockdown.configLock.denied) {
      failures.denialBypass.push(
        "Locked DuckDB configuration unexpectedly permitted enable_external_access mutation",
      );
    }
    if (!denials.postLockdown.externalAccess.denied) {
      failures.denialBypass.push(
        "Locked DuckDB session unexpectedly permitted post-lockdown external file read",
      );
    }
    ["excel", "httpfs"].forEach((extName) => {
      if (!denials.postLockdown[extName].install.denied) {
        failures.denialBypass.push(
          `Post-lockdown unselected extension '${extName}' unexpectedly permitted extension install`,
        );
      }
      if (!denials.postLockdown[extName].load.denied) {
        failures.denialBypass.push(
          `Post-lockdown unselected extension '${extName}' unexpectedly permitted extension load`,
        );
      }
    });

    const xlsxDriverRegistered = payload.xlsxDriverRegistered === true;
    if (payload.xlsxDriverRegistered !== false) {
      failures.denialBypass.push(
        "Forbidden GDAL XLSX driver is registered in spatial extension",
      );
    }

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

    const embeddedProjConfirmed =
      payload.projData?.source === "embedded_memvfs";
    if (!embeddedProjConfirmed) {
      failures.projData.push(
        "Probe did not confirm embedded memvfs PROJ database source",
      );
    }

    const offlineTransformVerified =
      embeddedProjConfirmed &&
      numericFields.x.withinTolerance &&
      numericFields.y.withinTolerance &&
      numericFields.projectedCrsX.withinTolerance &&
      numericFields.projectedCrsY.withinTolerance;

    const failureCategory = _pickFailureCategory(failures);
    const ok = failureCategory === null;

    return makeSafeProbeReport(
      {
        ok,
        target: kit.target,
        executionMode,
        duckdbVersion: payload.duckdbVersion,
        xlsxDriverRegistered,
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
          source: payload.projData?.source ?? "embedded_memvfs",
          externalArchive: "share/proj/proj.db",
          projDbExists: projPrecheck.projDbExists,
          projDbValidSqlite: projPrecheck.projDbValidSqlite,
          requiredCrsPresent: projPrecheck.requiredCrsPresent,
          projDbBytes: projPrecheck.projDbBytes,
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
          compileMs,
          codesignMs: signInfo.codesignMs,
          executeMs: runResult.durationMs,
          probeInternalMs: payload.timingsMs ?? {},
          totalMs: _roundMs(performance.now() - totalStart),
        },
        preSignSize,
        size: signedSize,
        denials,
        failureCategory,
        failures,
      },
      allRedactedPaths,
    );
  } finally {
    if (!keepWorkDir) {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }
}

/**
 * Verifies a native DuckDB kit by validating the manifest and archives first,
 * checking the external PROJ SQLite database, compiling the standalone C++
 * probe, signing it with hardened runtime and intact library validation,
 * executing it inside an empty-HOME no-network sandbox, and comparing
 * normalized results against stock DuckDB 1.5.5.
 */
export async function verifyKit(kit, options = {}) {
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
    validateOptions,
    compileProbeFn = compileProbe,
    signRunner,
  } = options ?? {};

  validateKit(kit, validateOptions);

  const totalStart = performance.now();
  const executionMode =
    kit.target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";
  const staticArchives = _getStaticArchiveNamesFromKit(kit);
  const redactedPaths = _getRedactedPathsFromKit(kit);
  const projPrecheck = verifyExternalProjDatabase(kit.projData);

  if (!projPrecheck.projDbValidSqlite || !projPrecheck.requiredCrsPresent) {
    const failures = _emptyFailures();
    failures.projData.push(projPrecheck.errorMessage);
    return makeSafeProbeReport(
      _makeFailedProbeReport(
        {
          target: kit.target,
          executionMode,
          sandboxProfilePath,
          staticArchives,
          projPrecheck,
          totalStart,
        },
        { failures },
      ),
      redactedPaths,
    );
  }

  if (probeBinaryOverride) {
    return runSignedProbeVerification({
      kit,
      binaryPath: probeBinaryOverride,
      compileMs: 0,
      referencePath,
      referenceOverride,
      sqlPath,
      sandboxProfilePath,
      entitlementsPath,
      signRunner,
      keepWorkDir,
      redactedPaths,
      totalStart,
    });
  }

  const compileDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "duckdb-verify-compile-"),
  );
  const compiledPath = path.join(compileDir, "probe");

  try {
    const compiled = await compileProbeFn(kit, {
      probeSourcePath,
      outputPath: compiledPath,
      extraCompileFlags,
    });

    return await runSignedProbeVerification({
      kit,
      binaryPath: compiled.binaryPath,
      compileMs: compiled.compileMs,
      referencePath,
      referenceOverride,
      sqlPath,
      sandboxProfilePath,
      entitlementsPath,
      signRunner,
      keepWorkDir,
      redactedPaths: [...redactedPaths, compileDir],
      totalStart,
    });
  } finally {
    if (!keepWorkDir) {
      fs.rmSync(compileDir, { recursive: true, force: true });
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
    ? loadAndValidateKitFromPath(args.kitPath, {
        expectedTarget: args.target,
      })
    : await buildKit({
        target: args.target,
        cacheDir: args.cacheDir,
        offline: true,
      });

  const report = makeSafeProbeReport(
    await verifyKit(kit, {
      referencePath: args.referencePath,
    }),
    _getRedactedPathsFromKit(kit, [args.kitPath, args.cacheDir, args.outPath]),
  );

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
  const cliArgv = process.argv.slice(2);
  _main().catch((error) => {
    const message = sanitizeDiagnosticText(
      error?.message ?? String(error),
      getCliPathsFromArgv(cliArgv),
    );
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}

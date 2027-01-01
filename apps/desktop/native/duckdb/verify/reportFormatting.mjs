/**
 * Probe failure classification, failed-report assembly, and diagnostic
 * redaction for native DuckDB kit verification reports.
 */
import path from "node:path";
import { performance } from "node:perf_hooks";
import { sanitizeDiagnosticText } from "../probeRunnerHelpers.mjs";
import { roundMs } from "../toolchainHelpers.mjs";
import { makeEmptyDenials, makeEmptyFailures } from "./constants.mjs";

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

/**
 * Normalizes a raw probe denial outcome into `{ denied, reasonCode }` with an
 * allowlisted reason code. Used by `makeSafeProbeReport` and
 * `probeVerification`.
 */
export function sanitizeDenialOutcome(raw) {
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

/**
 * Returns the highest-priority failure category for a failures bucket map, or
 * `null` when every bucket is empty. Used by `probeVerification` and
 * `makeFailedProbeReport`.
 */
export function pickFailureCategory(failures) {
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

/**
 * Builds a complete failed probe verification report with default empty metric
 * fields and the derived `failureCategory`. Used by `verifyKit` and
 * `runSignedProbeVerification`.
 */
export function makeFailedProbeReport(baseContext, overrides = {}) {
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
      totalMs: roundMs(performance.now() - totalStart),
    },
    preSignSize,
    size,
    denials: denials ?? makeEmptyDenials(sandboxProfilePath),
    failureCategory: pickFailureCategory(failures),
    failures,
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

  if (SANDBOX_FAILURE_PATTERNS.some((pattern) => pattern.test(combined))) {
    return { category: "sandbox", reason: combined, unsignedDylibs: [] };
  }

  return {
    category: "calculation",
    reason:
      combined ||
      `Probe failed with exitCode=${String(exitCode)} signal=${String(signal)}`,
    unsignedDylibs: [],
  };
}

function _makeSafeDenials(rawDenials, cleanList) {
  const preLockdown = rawDenials.preLockdown ?? {};
  const postLockdown = rawDenials.postLockdown ?? {};

  return {
    networkSandboxApplied: Boolean(rawDenials.networkSandboxApplied),
    sandboxProfile:
      typeof rawDenials.sandboxProfile === "string"
        ? path.basename(rawDenials.sandboxProfile)
        : "",
    freshHomeUsed: Boolean(rawDenials.freshHomeUsed),
    extensionCacheUnset: Boolean(rawDenials.extensionCacheUnset),
    preLockdown: {
      excel: {
        install: sanitizeDenialOutcome(preLockdown.excel?.install),
        load: sanitizeDenialOutcome(preLockdown.excel?.load),
      },
      httpfs: {
        install: sanitizeDenialOutcome(preLockdown.httpfs?.install),
        load: sanitizeDenialOutcome(preLockdown.httpfs?.load),
      },
      pathLoad: sanitizeDenialOutcome(preLockdown.pathLoad),
    },
    postLockdown: {
      configLock: sanitizeDenialOutcome(postLockdown.configLock),
      externalAccess: sanitizeDenialOutcome(postLockdown.externalAccess),
      excel: {
        install: sanitizeDenialOutcome(postLockdown.excel?.install),
        load: sanitizeDenialOutcome(postLockdown.excel?.load),
      },
      httpfs: {
        install: sanitizeDenialOutcome(postLockdown.httpfs?.install),
        load: sanitizeDenialOutcome(postLockdown.httpfs?.load),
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
}

/**
 * Strips private host paths, temp paths, and SQL excerpts from a probe
 * verification report while preserving failure categories, denial reason
 * codes, numeric results, and binary metadata.
 */
export function makeSafeProbeReport(report, redactedPaths = []) {
  const cleanList = (list) =>
    Array.isArray(list)
      ? list.map((item) => sanitizeDiagnosticText(item, redactedPaths))
      : [];

  const rawProj = report.projData ?? {};
  const rawFailures = report.failures ?? makeEmptyFailures();
  const rawLinked = report.linkedParts ?? {};
  const rawReference = report.referenceComparison ?? {
    referenceDuckdbVersion: "",
    matches: false,
    mismatches: [],
  };

  return {
    ...report,
    linkedParts: {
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
    },
    projData: {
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
    },
    referenceComparison: {
      referenceDuckdbVersion: rawReference.referenceDuckdbVersion ?? "",
      matches: Boolean(rawReference.matches),
      mismatches: cleanList(rawReference.mismatches),
    },
    denials: _makeSafeDenials(report.denials ?? {}, cleanList),
    failures: {
      unsignedDependency: cleanList(rawFailures.unsignedDependency),
      calculation: cleanList(rawFailures.calculation),
      codesign: cleanList(rawFailures.codesign),
      sandbox: cleanList(rawFailures.sandbox),
      denialBypass: cleanList(rawFailures.denialBypass),
      projData: cleanList(rawFailures.projData),
    },
  };
}

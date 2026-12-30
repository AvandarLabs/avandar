/**
 * Denial-bypass evaluation and stock DuckDB reference comparison helpers used
 * by `runSignedProbeVerification`.
 */
import { performance } from "node:perf_hooks";
import { REQUIRED_EXTENSIONS } from "../build.mjs";
import { arraysEqual, roundMs } from "../toolchainHelpers.mjs";
import { DEFAULT_TOLERANCES } from "./constants.mjs";
import {
  pickFailureCategory,
  sanitizeDenialOutcome,
} from "./reportFormatting.mjs";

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

function _jsonRowsEqual(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((row, idx) => {
      const other = right[idx];
      return (
        other &&
        row.id === other.id &&
        row.category === other.category &&
        row.weight === other.weight &&
        row.flag === other.flag
      );
    })
  );
}

function _monthBreakdownEqual(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((entry, idx) => {
      const other = right[idx];
      return (
        other && entry.month === other.month && entry.count === other.count
      );
    })
  );
}

/**
 * Normalizes pre- and post-lockdown denial outcomes from a probe payload and
 * returns `{ denials, denialBypassFailures }`. Called by
 * `runSignedProbeVerification`.
 */
export function evaluateDenialsAndBypasses(payload, baseDenials) {
  const preLockdown = payload.denials?.preLockdown ?? {};
  const postLockdown = payload.denials?.postLockdown ?? {};

  const denials = {
    ...baseDenials,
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

  const preLockdownChecks = [
    ["excel install", denials.preLockdown.excel.install],
    ["excel load", denials.preLockdown.excel.load],
    ["httpfs install", denials.preLockdown.httpfs.install],
    ["httpfs load", denials.preLockdown.httpfs.load],
    ["path-based extension load", denials.preLockdown.pathLoad],
  ];

  const denialBypassFailures = [
    ...preLockdownChecks
      .filter(
        ([, outcome]) =>
          !outcome.denied || outcome.reasonCode !== "compile_time_disabled",
      )
      .map(
        ([label, outcome]) =>
          `Pre-lockdown ${label} refusal must report compile_time_disabled (got denied=${String(outcome.denied)}, reasonCode=${outcome.reasonCode})`,
      ),
    !denials.postLockdown.configLock.denied
      ? "Locked DuckDB configuration unexpectedly permitted enable_external_access mutation"
      : undefined,
    !denials.postLockdown.externalAccess.denied
      ? "Locked DuckDB session unexpectedly permitted post-lockdown external file read"
      : undefined,
    ...["excel", "httpfs"].flatMap((extName) =>
      [
        !denials.postLockdown[extName].install.denied
          ? `Post-lockdown unselected extension '${extName}' unexpectedly permitted extension install`
          : undefined,
        !denials.postLockdown[extName].load.denied
          ? `Post-lockdown unselected extension '${extName}' unexpectedly permitted extension load`
          : undefined,
      ].filter(Boolean),
    ),
    payload.xlsxDriverRegistered !== false
      ? "Forbidden GDAL XLSX driver is registered in spatial extension"
      : undefined,
  ].filter(Boolean);

  return { denials, denialBypassFailures };
}

/**
 * Compares a parsed probe JSON payload against the stock DuckDB reference
 * fixture, returning `{ numericDifferences, mismatches,
 * offlineTransformVerified }`. Called by `runSignedProbeVerification`.
 */
export function comparePayloadToReference(payload, reference) {
  const tolerances = { ...DEFAULT_TOLERANCES, ...(reference.tolerances ?? {}) };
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
  const numericDifferences = {
    ...numericFields,
    maxAbsDiff: numericValues.reduce(
      (max, entry) => Math.max(max, entry.absDiff),
      0,
    ),
    allWithinTolerance: numericValues.every((entry) => entry.withinTolerance),
  };

  const mismatches = [
    payload.duckdbVersion !== reference.duckdbVersion
      ? `DuckDB version mismatch: expected ${reference.duckdbVersion}, got ${payload.duckdbVersion}`
      : undefined,
    !_jsonRowsEqual(payload.jsonRows, reference.jsonRows)
      ? `JSON extraction rows mismatch: expected ${JSON.stringify(reference.jsonRows)}, got ${JSON.stringify(payload.jsonRows)}`
      : undefined,
    !arraysEqual(payload.monthCounts, reference.monthCounts)
      ? `America/New_York month counts mismatch: expected ${JSON.stringify(reference.monthCounts)}, got ${JSON.stringify(payload.monthCounts)}`
      : undefined,
    !_monthBreakdownEqual(payload.monthBreakdown, reference.monthBreakdown)
      ? `America/New_York month breakdown mismatch: expected ${JSON.stringify(reference.monthBreakdown)}, got ${JSON.stringify(payload.monthBreakdown)}`
      : undefined,
    payload.intersects !== reference.intersects
      ? `ST_Intersects mismatch: expected ${reference.intersects}, got ${payload.intersects}`
      : undefined,
    payload.disjointIntersects !== reference.disjointIntersects
      ? `Disjoint ST_Intersects mismatch: expected ${reference.disjointIntersects}, got ${payload.disjointIntersects}`
      : undefined,
    ...Object.entries(numericFields)
      .filter(([, entry]) => !entry.withinTolerance)
      .map(
        ([fieldName, entry]) =>
          `Numeric mismatch for '${fieldName}': actual=${entry.actual}, reference=${entry.reference}, absDiff=${entry.absDiff}, tolerance=${entry.tolerance}`,
      ),
  ].filter(Boolean);

  const offlineTransformVerified =
    numericFields.x.withinTolerance &&
    numericFields.y.withinTolerance &&
    numericFields.projectedCrsX.withinTolerance &&
    numericFields.projectedCrsY.withinTolerance;

  return { numericDifferences, mismatches, offlineTransformVerified };
}

/**
 * Assembles the final probe verification report from a parsed probe payload,
 * stock reference comparison, and denial checks. Called by
 * `runSignedProbeVerification`.
 */
export function assembleSuccessProbeReport(params) {
  const {
    kit,
    executionMode,
    projPrecheck,
    compileMs,
    totalStart,
    reference,
    stage,
    payload,
  } = params;
  const { binaryInfo, signInfo, runResult, linkedParts } = stage;
  const loadedExtensions = payload.loadedExtensions ?? [];
  const { denials, denialBypassFailures } = evaluateDenialsAndBypasses(
    payload,
    stage.denials,
  );
  const { numericDifferences, mismatches, offlineTransformVerified } =
    comparePayloadToReference(payload, reference);

  const failures = {
    ...stage.failures,
    denialBypass: [...stage.failures.denialBypass, ...denialBypassFailures],
    calculation: [
      ...stage.failures.calculation,
      ...(!arraysEqual(loadedExtensions, REQUIRED_EXTENSIONS)
        ? [
            `Loaded extensions mismatch: expected [${REQUIRED_EXTENSIONS.join(", ")}], got [${loadedExtensions.join(", ")}]`,
          ]
        : []),
      ...mismatches,
    ],
  };
  const failureCategory = pickFailureCategory(failures);

  return {
    ok: failureCategory === null,
    target: kit.target,
    executionMode,
    duckdbVersion: payload.duckdbVersion,
    xlsxDriverRegistered: payload.xlsxDriverRegistered === true,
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
    linkedParts: { ...linkedParts, extensions: loadedExtensions },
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
      totalMs: roundMs(performance.now() - totalStart),
    },
    preSignSize: binaryInfo.size,
    size: signInfo.signedSize,
    denials,
    failureCategory,
    failures,
  };
}

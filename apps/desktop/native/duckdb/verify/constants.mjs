/**
 * Shared constants, tolerances, and empty-structure builders for native DuckDB
 * kit verification.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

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

/**
 * Returns a fresh empty denial outcome record. Used by `reportFormatting` and
 * `probeVerification`.
 */
export function makeEmptyDenialOutcome() {
  return {
    denied: false,
    reasonCode: "not_tested",
  };
}

/**
 * Returns a fresh empty denials object for failed or pre-execution probe
 * reports. Used by `reportFormatting` and `probeVerification`.
 */
export function makeEmptyDenials(sandboxProfilePath) {
  return {
    networkSandboxApplied: false,
    sandboxProfile: path.basename(sandboxProfilePath),
    freshHomeUsed: false,
    extensionCacheUnset: false,
    preLockdown: {
      excel: {
        install: makeEmptyDenialOutcome(),
        load: makeEmptyDenialOutcome(),
      },
      httpfs: {
        install: makeEmptyDenialOutcome(),
        load: makeEmptyDenialOutcome(),
      },
      pathLoad: makeEmptyDenialOutcome(),
    },
    postLockdown: {
      configLock: makeEmptyDenialOutcome(),
      externalAccess: makeEmptyDenialOutcome(),
      excel: {
        install: makeEmptyDenialOutcome(),
        load: makeEmptyDenialOutcome(),
      },
      httpfs: {
        install: makeEmptyDenialOutcome(),
        load: makeEmptyDenialOutcome(),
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

/**
 * Returns a fresh empty failure-category bucket map. Used by `verifyKit`,
 * `probeVerification`, and `reportFormatting`.
 */
export function makeEmptyFailures() {
  return {
    unsignedDependency: [],
    calculation: [],
    codesign: [],
    sandbox: [],
    denialBypass: [],
    projData: [],
  };
}

/**
 * Extracts the ordered basenames of static archives referenced by a kit
 * manifest. Used by `verifyKit` and `runSignedProbeVerification`.
 */
export function getStaticArchiveNamesFromKit(kit) {
  return [
    ...(kit.library ? [path.basename(kit.library)] : []),
    ...(Array.isArray(kit.linkFlags)
      ? kit.linkFlags
          .filter((flag) => typeof flag === "string" && flag.endsWith(".a"))
          .map((flag) => path.basename(flag))
      : []),
  ];
}

/**
 * Collects kit paths and caller-supplied extra paths to redact from probe
 * diagnostics. Used by `verifyKit`, `runSignedProbeVerification`, and CLI.
 */
export function getRedactedPathsFromKit(kit, extraPaths = []) {
  const kitRoot = kit?.library
    ? path.dirname(path.dirname(kit.library))
    : undefined;
  return [kitRoot, kit?.projData, kit?.includeDir, ...extraPaths].filter(
    (entry) => typeof entry === "string" && entry.length > 0,
  );
}

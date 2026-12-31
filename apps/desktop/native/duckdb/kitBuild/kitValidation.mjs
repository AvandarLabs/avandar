/**
 * Manifest schema, containment, archive inventory, and entry-point validators
 * for cached and freshly staged native DuckDB kits.
 */
import fs from "node:fs";
import path from "node:path";
import {
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
  REQUIRED_EXTENSIONS,
  REQUIRED_SYSTEM_LIBS,
} from "../recipeHelpers.mjs";
import {
  extractGeosCapiVersionFromArchive,
  getTargetConfigFromTarget,
  inspectDefinedSymbols,
  inspectMachOArchs,
} from "../toolchainHelpers.mjs";
import { DEFAULT_INPUTS_PATH, DUCKDB_VERSION } from "./constants.mjs";
import { makeArtifactDigest } from "./kitDigest.mjs";
import {
  assertKitArchitectures,
  assertKitContainment,
  assertKitFilesystem,
  assertKitLicenses,
  assertKitSymbols,
} from "./kitSymbolChecks.mjs";

function _assertKitRequiredFields(kit) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest must be an object");
  }
  const requiredStringFields = [
    "version",
    "target",
    "inputDigest",
    "artifactDigest",
    "includeDir",
    "library",
    "projData",
  ];
  requiredStringFields.forEach((field) => {
    if (typeof kit[field] !== "string" || kit[field].length === 0) {
      throw new Error(
        `Kit manifest field '${field}' must be a non-empty string`,
      );
    }
  });
  if (kit.version !== DUCKDB_VERSION) {
    throw new Error(
      `Unsupported DuckDB kit version '${kit.version}': expected '${DUCKDB_VERSION}'`,
    );
  }
  if (!/^[0-9a-f]{64}$/.test(kit.inputDigest)) {
    throw new Error(
      `Kit manifest inputDigest '${kit.inputDigest}' is not a valid SHA-256 digest`,
    );
  }
  if (!/^[0-9a-f]{64}$/.test(kit.artifactDigest)) {
    throw new Error(
      `Kit manifest artifactDigest '${kit.artifactDigest}' is not a valid SHA-256 digest`,
    );
  }
}

function _assertKitCollectionsAndSdkSchema(kit) {
  if (!Array.isArray(kit.linkFlags) || kit.linkFlags.length === 0) {
    throw new Error("Kit manifest field 'linkFlags' must be a non-empty array");
  }
  if (
    kit.linkFlags.some(
      (flag) => typeof flag !== "string" || flag.trim().length === 0,
    )
  ) {
    throw new Error(
      "Kit manifest field 'linkFlags' must contain only non-empty strings",
    );
  }
  if (!Array.isArray(kit.extensions) || kit.extensions.length === 0) {
    throw new Error(
      "Kit manifest field 'extensions' must be a non-empty array",
    );
  }
  if (!Array.isArray(kit.licenses) || kit.licenses.length === 0) {
    throw new Error("Kit manifest field 'licenses' must be a non-empty array");
  }
  kit.licenses.forEach((entry) => {
    const validEntry =
      entry &&
      typeof entry.name === "string" &&
      entry.name.length > 0 &&
      typeof entry.version === "string" &&
      entry.version.length > 0 &&
      typeof entry.license === "string" &&
      entry.license.length > 0 &&
      typeof entry.path === "string" &&
      entry.path.length > 0;
    if (!validEntry) {
      throw new Error(
        "Kit manifest field 'licenses' entries must define non-empty name, version, license, and path",
      );
    }
  });
  if (!kit.sdk || typeof kit.sdk !== "object") {
    throw new Error("Kit manifest field 'sdk' must be an object");
  }
  ["deploymentTarget", "macosSdkVersion", "compilerVersion"].forEach(
    (sdkField) => {
      if (
        typeof kit.sdk[sdkField] !== "string" ||
        kit.sdk[sdkField].length === 0
      ) {
        throw new Error(
          `Kit manifest field 'sdk.${sdkField}' must be a non-empty string`,
        );
      }
    },
  );
}

function _assertKitSdk(kit, options) {
  const { expectedDeploymentTarget = "15.0", expectedSdk } = options;
  if (kit.sdk.deploymentTarget !== expectedDeploymentTarget) {
    throw new Error(
      `Kit sdk.deploymentTarget mismatch: expected '${expectedDeploymentTarget}', got '${kit.sdk.deploymentTarget}'`,
    );
  }
  if (!expectedSdk) {
    return;
  }
  ["deploymentTarget", "macosSdkVersion", "compilerVersion"].forEach(
    (field) => {
      if (kit.sdk[field] !== expectedSdk[field]) {
        throw new Error(
          `Kit sdk.${field} mismatch: expected '${expectedSdk[field]}', got '${kit.sdk[field]}'`,
        );
      }
    },
  );
}

function _assertAllowedExtensions(extensions) {
  const normalized = [...extensions].sort();
  const unexpected = normalized.filter(
    (name) => !REQUIRED_EXTENSIONS.includes(name),
  );
  if (unexpected.length > 0) {
    throw new Error(
      `Unexpected extension(s) in kit manifest: ${unexpected.join(", ")}`,
    );
  }
  const missing = REQUIRED_EXTENSIONS.filter(
    (name) => !normalized.includes(name),
  );
  if (missing.length > 0) {
    throw new Error(
      `Missing required extension(s) in kit manifest: ${missing.join(", ")}`,
    );
  }
  if (normalized.length !== REQUIRED_EXTENSIONS.length) {
    throw new Error("Duplicate extension entries found in kit manifest");
  }
}

function _assertArchiveInventory(kit) {
  if (path.basename(kit.library) !== KIT_STATIC_ARCHIVES[0]) {
    throw new Error(
      `Core DuckDB archive must be named '${KIT_STATIC_ARCHIVES[0]}', got '${path.basename(kit.library)}'`,
    );
  }
  const linkArchiveNames = kit.linkFlags
    .filter((flag) => flag.endsWith(".a"))
    .map((archivePath) => path.basename(archivePath));
  const missingGeos = ["libgeos_c.a", "libgeos.a"].filter(
    (name) => !linkArchiveNames.includes(name),
  );
  if (missingGeos.length > 0) {
    throw new Error(
      `Kit linkFlags must preserve separate GEOS archive(s): missing ${missingGeos.join(", ")}`,
    );
  }
  const allArchiveNames = [path.basename(kit.library), ...linkArchiveNames];
  const uniqueArchiveNames = new Set(allArchiveNames);
  if (uniqueArchiveNames.size !== allArchiveNames.length) {
    throw new Error(
      "Duplicate static archive entries found in kit library and linkFlags",
    );
  }
  const unexpectedArchives = allArchiveNames.filter(
    (name) => !KIT_STATIC_ARCHIVES.includes(name),
  );
  if (unexpectedArchives.length > 0) {
    throw new Error(
      `Unexpected static archive(s) in kit linkFlags: ${unexpectedArchives.join(", ")}`,
    );
  }
  const missingArchives = KIT_STATIC_ARCHIVES.filter(
    (name) => !uniqueArchiveNames.has(name),
  );
  if (missingArchives.length > 0) {
    throw new Error(
      `Missing required static archive(s) in kit linkFlags: ${missingArchives.join(", ")}`,
    );
  }
}

function _assertLinkFlagsAndArchives(kit, kitDir) {
  _assertArchiveInventory(kit);
  const nonArchiveFlags = kit.linkFlags.filter((flag) => !flag.endsWith(".a"));
  REQUIRED_SYSTEM_LIBS.forEach((flag) => {
    if (!nonArchiveFlags.includes(flag)) {
      throw new Error(`Missing required system linkFlags entry '${flag}'`);
    }
  });
  const allowedNonArchiveTokens = new Set(REQUIRED_SYSTEM_LIBS);
  const unexpectedFlags = nonArchiveFlags.filter(
    (flag) => !allowedNonArchiveTokens.has(flag),
  );
  if (unexpectedFlags.length > 0) {
    throw new Error(
      `Unexpected linkFlags entries in kit manifest: ${unexpectedFlags.join(", ")}`,
    );
  }
  const expectedLinkFlags = makeExpectedLinkFlagsFromKitRoot(kitDir);
  const mismatchIndex = expectedLinkFlags.findIndex(
    (expectedFlag, index) => kit.linkFlags[index] !== expectedFlag,
  );
  if (
    kit.linkFlags.length !== expectedLinkFlags.length ||
    mismatchIndex !== -1
  ) {
    const effectiveMismatchIndex =
      mismatchIndex === -1 ? expectedLinkFlags.length : mismatchIndex;
    throw new Error(
      `Kit linkFlags order mismatch at index ${effectiveMismatchIndex}: expected '${expectedLinkFlags[effectiveMismatchIndex] ?? "end"}', got '${kit.linkFlags[effectiveMismatchIndex] ?? "missing"}'`,
    );
  }
}

/**
 * Validates a native DuckDB kit manifest and its on-disk artifacts, returning
 * the validated manifest object. Use before consuming any cached or freshly
 * staged kit.
 */
export function validateKit(kit, options = {}) {
  const {
    expectedTarget,
    expectedInputDigest,
    expectedKitDir,
    expectedInputs,
    expectedDeploymentTarget,
    expectedSdk,
    expectedGeosCapi,
    inspectArchs = inspectMachOArchs,
    inspectSymbols = inspectDefinedSymbols,
    inspectGeosCapi = extractGeosCapiVersionFromArchive,
  } = options;

  _assertKitRequiredFields(kit);
  _assertKitCollectionsAndSdkSchema(kit);

  const targetConfig = getTargetConfigFromTarget(kit.target);
  if (expectedTarget && kit.target !== expectedTarget) {
    throw new Error(
      `Target mismatch: expected '${expectedTarget}', got '${kit.target}'`,
    );
  }
  if (expectedInputDigest && kit.inputDigest !== expectedInputDigest) {
    throw new Error(
      `Input digest mismatch: expected '${expectedInputDigest}', got '${kit.inputDigest}'`,
    );
  }

  const resolvedInputs =
    expectedInputs ?? JSON.parse(fs.readFileSync(DEFAULT_INPUTS_PATH, "utf8"));
  _assertKitSdk(kit, {
    expectedDeploymentTarget:
      expectedDeploymentTarget ?? resolvedInputs.deploymentTarget ?? "15.0",
    expectedSdk,
  });
  _assertAllowedExtensions(kit.extensions);

  const derivedKitDir = path.resolve(path.dirname(path.dirname(kit.library)));
  if (expectedKitDir && derivedKitDir !== path.resolve(expectedKitDir)) {
    throw new Error(
      `Kit directory mismatch: manifest library resides in '${derivedKitDir}', outside expected kit directory '${path.resolve(expectedKitDir)}'`,
    );
  }

  const kitDir = expectedKitDir ? path.resolve(expectedKitDir) : derivedKitDir;
  assertKitContainment(kit, kitDir);
  _assertLinkFlagsAndArchives(kit, kitDir);
  assertKitLicenses(kit, kitDir, resolvedInputs);
  assertKitFilesystem(kit);
  assertKitContainment(kit, kitDir);

  const actualArtifactDigest = makeArtifactDigest(kitDir);
  if (actualArtifactDigest !== kit.artifactDigest) {
    throw new Error(
      `Artifact digest mismatch for cached kit at ${kitDir}: expected ${kit.artifactDigest}, got ${actualArtifactDigest}`,
    );
  }

  assertKitArchitectures(kit, targetConfig, inspectArchs);
  const resolvedExpectedGeosCapi =
    expectedGeosCapi !== undefined
      ? expectedGeosCapi
      : resolvedInputs.sources?.find((source) => source.name === "geos")
          ?.capiVersion;
  assertKitSymbols(
    kit,
    inspectSymbols,
    inspectGeosCapi,
    resolvedExpectedGeosCapi,
  );
  return kit;
}

/**
 * Loads a `kit.json` manifest from a file or kit directory path and validates
 * it against its containing directory and optional constraints before callers
 * compile, verify, relink, or compare against it.
 */
export function loadAndValidateKitFromPath(kitPath, options = {}) {
  if (typeof kitPath !== "string" || kitPath.trim().length === 0) {
    throw new Error("kitPath must be a non-empty string");
  }
  const resolved = path.resolve(kitPath);
  const manifestPath =
    fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
      ? path.join(resolved, "kit.json")
      : resolved;

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Kit manifest not found: ${manifestPath}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(
      `Failed to parse kit manifest at ${manifestPath}: ${error.message}`,
    );
  }

  return validateKit(parsed, {
    ...options,
    expectedKitDir: path.dirname(manifestPath),
  });
}

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { buildNativeKit } from "./buildNativeKit.mjs";
import {
  getCliPathsFromArgv,
  sanitizeDiagnosticText,
} from "./probeRunnerHelpers.mjs";
import {
  FORBIDDEN_GEOS_HOST_ARCHIVES,
  getExpectedLicenseEntriesFromInputs,
  getRecipeSha256,
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
  REQUIRED_EXTENSION_CLASSES,
  REQUIRED_EXTENSIONS,
  REQUIRED_SYSTEM_LIBS,
} from "./recipeHelpers.mjs";
import {
  detectToolchain,
  extractGeosCapiVersionFromArchive,
  getTargetConfigFromTarget,
  inspectDefinedSymbols,
  inspectMachOArchs,
  runCommand,
  sha256Buffer,
  sha256File,
  sha512File,
  SUPPORTED_TARGETS,
} from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, "../../../..");

/**
 * The only DuckDB release this toolchain supports. Use it to reject kits
 * built from another release or to label results captured from stock DuckDB.
 */
export const DUCKDB_VERSION = "1.5.5";

/**
 * Default directory for downloaded source archives and built kits, used when
 * a caller passes no `cacheDir`. Pass it explicitly to reuse the local kits,
 * for example in tests that run offline.
 */
export const DEFAULT_CACHE_DIR = path.join(
  REPO_ROOT,
  ".temp",
  "desktop-duckdb",
);

/**
 * Default manifest of pinned source archives, digests, and build options.
 * Builds read it when a caller passes no `inputsPath`, for example to find
 * and verify the GEOS source archive.
 */
export const DEFAULT_INPUTS_PATH = path.join(MODULE_DIR, "inputs.json");

/**
 * Default CMake configuration that selects the extensions statically linked
 * into a kit. Its contents are part of the input digest, so editing this file
 * produces a new cache entry.
 */
export const DEFAULT_EXTENSIONS_CMAKE_PATH = path.join(
  MODULE_DIR,
  "extensions.cmake",
);

export { REQUIRED_EXTENSIONS, SUPPORTED_TARGETS };

const LOAD_STATIC_EXTENSION_PATTERN =
  /^_?_ZN6duckdb6DuckDB19LoadStaticExtensionINS_(\d+)([A-Za-z0-9_]+)EEEvv$/;

const EXTENSION_LOAD_PATTERN =
  /^_?_ZN6duckdb(\d+)([A-Za-z0-9_]+)4LoadERNS_15ExtensionLoaderE$/;

const LOCK_POLL_MS = 250;
const STALE_OWNERLESS_LOCK_MS = 5000;
const LOCK_TIMEOUT_MS = 60 * 60 * 1000;

function _loadDefaultInputs() {
  return JSON.parse(fs.readFileSync(DEFAULT_INPUTS_PATH, "utf8"));
}

function _canonicalizeJson(value) {
  if (Array.isArray(value)) {
    return value.map((item) => _canonicalizeJson(item));
  }
  if (value !== null && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        if (value[key] !== undefined) {
          acc[key] = _canonicalizeJson(value[key]);
        }
        return acc;
      }, {});
  }
  return value;
}

function _normalizeBuildOptions(rawOptions = {}) {
  return {
    cmakeBuildType: rawOptions.cmakeBuildType ?? "Release",
    extensionStaticBuild: rawOptions.extensionStaticBuild ?? true,
    disableExtensionLoad: rawOptions.disableExtensionLoad ?? true,
    spatialUseGeos: rawOptions.spatialUseGeos ?? true,
    spatialUseNetwork: rawOptions.spatialUseNetwork ?? false,
  };
}

function _getVerifiedSourceRef(inputs, sourceName, topLevelField) {
  const source = inputs.sources.find((entry) => entry.name === sourceName);
  if (!source) {
    return inputs[topLevelField];
  }
  const topLevelValue = inputs[topLevelField];
  if (topLevelValue && source.ref && topLevelValue !== source.ref) {
    throw new Error(
      `Commit ref mismatch for '${sourceName}': top-level '${topLevelField}' (${topLevelValue}) does not match source ref (${source.ref})`,
    );
  }
  const ref = source.ref ?? topLevelValue;
  if (!ref) {
    throw new Error(`Missing commit ref for source '${sourceName}'`);
  }
  return ref;
}

function _makeInputDigest(options) {
  const {
    target,
    targetConfig,
    deploymentTarget,
    toolchain,
    extensionsCmakeSha256,
    recipeSha256,
    inputs,
    buildOptions,
    recipeModuleDir = MODULE_DIR,
  } = options;

  const normalized = _canonicalizeJson({
    schemaVersion: 3,
    duckdbVersion: inputs.duckdbVersion,
    target,
    targetConfig: {
      osxArch: targetConfig.osxArch,
      lipoArch: targetConfig.lipoArch,
      duckdbPlatform: targetConfig.duckdbPlatform,
    },
    deploymentTarget,
    compilerVersion: toolchain.compilerVersion,
    macosSdkVersion: toolchain.macosSdkVersion,
    extensions: [...inputs.extensions].sort(),
    buildOptions,
    extensionsCmakeSha256,
    recipeSha256,
    sources: [...inputs.sources]
      .map((source) => ({
        name: source.name,
        version: source.version,
        capiVersion: source.capiVersion ?? null,
        portVersion: source.portVersion ?? null,
        ref: source.ref ?? source.version,
        filename: source.filename,
        sha256: source.sha256,
        sha512: source.sha512 ?? null,
        license: source.license ?? null,
        licenseFile: source.licenseFile ?? null,
        vendoredNotices: [...(source.vendoredNotices ?? [])]
          .map((notice) => ({
            id: notice.id,
            version: notice.version ?? null,
            license: notice.license ?? null,
            sourceRelativePath: notice.sourceRelativePath ?? null,
            repoLicenseFile: notice.repoLicenseFile ?? null,
            repoLicenseFileSha256: notice.repoLicenseFile
              ? sha256File(
                  path.resolve(recipeModuleDir, notice.repoLicenseFile),
                )
              : null,
          }))
          .sort((left, right) => left.id.localeCompare(right.id)),
      }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  });

  return sha256Buffer(Buffer.from(JSON.stringify(normalized), "utf8"));
}

function _walkKitFiles(rootDir, currentDir = rootDir) {
  return fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        return _walkKitFiles(rootDir, fullPath);
      }
      const relativePath = path
        .relative(rootDir, fullPath)
        .split(path.sep)
        .join("/");
      if (relativePath === "kit.json") {
        return [];
      }
      return [relativePath];
    });
}

function _makeArtifactDigest(kitDir) {
  const hash = crypto.createHash("sha256");
  _walkKitFiles(kitDir).forEach((relativePath) => {
    const fileBytes = fs.readFileSync(path.join(kitDir, relativePath));
    hash.update(
      `${relativePath}\0${fileBytes.length}\0${sha256Buffer(fileBytes)}\n`,
    );
  });
  return hash.digest("hex");
}

function _extractExtensionClassesFromSymbols(symbols) {
  const classes = symbols.flatMap((symbol) => {
    const staticMatch = symbol.match(LOAD_STATIC_EXTENSION_PATTERN);
    if (staticMatch && staticMatch[2].length === Number(staticMatch[1])) {
      return [staticMatch[2]];
    }
    const loadMatch = symbol.match(EXTENSION_LOAD_PATTERN);
    if (loadMatch && loadMatch[2].length === Number(loadMatch[1])) {
      return [loadMatch[2]];
    }
    return [];
  });
  return [...new Set(classes)].sort();
}

function _getArchivePathsFromKit(kit) {
  const linkFlagArchives = kit.linkFlags.filter((flag) => flag.endsWith(".a"));
  return [kit.library, ...linkFlagArchives];
}

function _assertPathInsideKitDir(kitDir, candidatePath, label) {
  const resolvedKitDir = path.resolve(kitDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const relativePath = path.relative(resolvedKitDir, resolvedCandidate);
  if (
    relativePath.length === 0 ||
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(
      `Kit manifest path '${label}' (${candidatePath}) must stay inside kit directory (${resolvedKitDir})`,
    );
  }

  if (fs.existsSync(resolvedKitDir) && fs.existsSync(resolvedCandidate)) {
    const realKitDir = fs.realpathSync(resolvedKitDir);
    const realCandidate = fs.realpathSync(resolvedCandidate);
    const realRelative = path.relative(realKitDir, realCandidate);
    if (
      realRelative.length === 0 ||
      realRelative.startsWith("..") ||
      path.isAbsolute(realRelative)
    ) {
      throw new Error(
        `Kit manifest path '${label}' (${candidatePath}) resolves outside kit directory (${realKitDir})`,
      );
    }
  }
}

function _assertKitSchema(kit) {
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

  if (!Array.isArray(kit.linkFlags) || kit.linkFlags.length === 0) {
    throw new Error("Kit manifest field 'linkFlags' must be a non-empty array");
  }
  const hasInvalidFlag = kit.linkFlags.some(
    (flag) => typeof flag !== "string" || flag.trim().length === 0,
  );
  if (hasInvalidFlag) {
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

function _assertKitSdk(kit, options) {
  const { expectedDeploymentTarget = "15.0", expectedSdk } = options;

  if (kit.sdk.deploymentTarget !== expectedDeploymentTarget) {
    throw new Error(
      `Kit sdk.deploymentTarget mismatch: expected '${expectedDeploymentTarget}', got '${kit.sdk.deploymentTarget}'`,
    );
  }

  if (expectedSdk) {
    if (kit.sdk.deploymentTarget !== expectedSdk.deploymentTarget) {
      throw new Error(
        `Kit sdk.deploymentTarget mismatch: expected '${expectedSdk.deploymentTarget}', got '${kit.sdk.deploymentTarget}'`,
      );
    }
    if (kit.sdk.macosSdkVersion !== expectedSdk.macosSdkVersion) {
      throw new Error(
        `Kit sdk.macosSdkVersion mismatch: expected '${expectedSdk.macosSdkVersion}', got '${kit.sdk.macosSdkVersion}'`,
      );
    }
    if (kit.sdk.compilerVersion !== expectedSdk.compilerVersion) {
      throw new Error(
        `Kit sdk.compilerVersion mismatch: expected '${expectedSdk.compilerVersion}', got '${kit.sdk.compilerVersion}'`,
      );
    }
  }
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

function _assertLinkFlagsAndArchives(kit, kitDir) {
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
    const idx = mismatchIndex === -1 ? expectedLinkFlags.length : mismatchIndex;
    throw new Error(
      `Kit linkFlags order mismatch at index ${idx}: expected '${expectedLinkFlags[idx] ?? "end"}', got '${kit.linkFlags[idx] ?? "missing"}'`,
    );
  }
}

function _assertKitContainment(kit, kitDir) {
  _assertPathInsideKitDir(kitDir, kit.library, "library");
  _assertPathInsideKitDir(kitDir, kit.includeDir, "includeDir");
  _assertPathInsideKitDir(kitDir, kit.projData, "projData");

  const expectedLibDir = path.join(path.resolve(kitDir), "lib");
  if (path.dirname(path.resolve(kit.library)) !== expectedLibDir) {
    throw new Error(
      `Kit library (${kit.library}) must reside directly in ${expectedLibDir}`,
    );
  }

  kit.linkFlags
    .filter((flag) => flag.endsWith(".a"))
    .forEach((archivePath) => {
      _assertPathInsideKitDir(kitDir, archivePath, "linkFlags archive");
    });

  kit.licenses.forEach((entry) => {
    _assertPathInsideKitDir(kitDir, entry.path, `license:${entry.name}`);
  });
}

function _assertKitLicenses(kit, kitDir, expectedInputs) {
  const expectedEntries = getExpectedLicenseEntriesFromInputs(expectedInputs);
  const actualByName = new Map();
  kit.licenses.forEach((entry) => {
    if (actualByName.has(entry.name)) {
      throw new Error(`Duplicate license entry in kit manifest: ${entry.name}`);
    }
    actualByName.set(entry.name, entry);
  });

  const expectedNames = new Set(expectedEntries.map((entry) => entry.name));
  const unexpectedNames = kit.licenses
    .map((entry) => entry.name)
    .filter((name) => !expectedNames.has(name));
  if (unexpectedNames.length > 0) {
    throw new Error(
      `Unexpected license notice(s) in kit manifest: ${unexpectedNames.join(", ")}`,
    );
  }

  expectedEntries.forEach((expected) => {
    const actual = actualByName.get(expected.name);
    if (!actual) {
      throw new Error(
        `Missing required license notice '${expected.name}' in kit manifest`,
      );
    }
    if (actual.version !== expected.version) {
      throw new Error(
        `License notice version mismatch for '${expected.name}': expected '${expected.version}', got '${actual.version}'`,
      );
    }
    if (actual.license !== expected.license) {
      throw new Error(
        `License identifier mismatch for '${expected.name}': expected '${expected.license}', got '${actual.license}'`,
      );
    }
    const expectedPath = path.resolve(kitDir, expected.relativePath);
    if (path.resolve(actual.path) !== expectedPath) {
      throw new Error(
        `License notice path mismatch for '${expected.name}': expected '${expectedPath}', got '${actual.path}'`,
      );
    }
  });
}

function _assertKitFilesystem(kit) {
  if (!fs.existsSync(kit.includeDir)) {
    throw new Error(`Kit includeDir does not exist: ${kit.includeDir}`);
  }
  ["duckdb.h", "duckdb.hpp"].forEach((header) => {
    const headerPath = path.join(kit.includeDir, header);
    if (!fs.existsSync(headerPath)) {
      throw new Error(`Missing required DuckDB header: ${headerPath}`);
    }
  });

  if (!fs.existsSync(path.join(kit.projData, "proj.db"))) {
    throw new Error(`Missing PROJ database in projData: ${kit.projData}`);
  }

  _getArchivePathsFromKit(kit).forEach((archivePath) => {
    if (!fs.existsSync(archivePath)) {
      throw new Error(`Missing static archive in kit: ${archivePath}`);
    }
  });

  kit.licenses.forEach((entry) => {
    if (!fs.existsSync(entry.path)) {
      throw new Error(
        `Missing license file for '${entry.name}': ${entry.path}`,
      );
    }
    if (fs.statSync(entry.path).size <= 0) {
      throw new Error(
        `License file for '${entry.name}' must not be empty: ${entry.path}`,
      );
    }
  });
}

function _assertKitArchitectures(kit, targetConfig, inspectArchs) {
  _getArchivePathsFromKit(kit).forEach((archivePath) => {
    const archs = inspectArchs(archivePath);
    if (archs.length !== 1 || archs[0] !== targetConfig.lipoArch) {
      throw new Error(
        `Target architecture mismatch for ${path.basename(archivePath)}: expected '${targetConfig.lipoArch}' for target '${kit.target}', got '${archs.join(" ")}'`,
      );
    }
  });
}

function _assertKitSymbols(
  kit,
  inspectSymbols,
  inspectGeosCapi,
  expectedGeosCapi,
) {
  const archiveByName = _getArchivePathsFromKit(kit).reduce(
    (acc, archivePath) => {
      acc[path.basename(archivePath)] = archivePath;
      return acc;
    },
    {},
  );

  const symbolCache = new Map();
  const getSymbols = (archiveName) => {
    if (!symbolCache.has(archiveName)) {
      symbolCache.set(archiveName, inspectSymbols(archiveByName[archiveName]));
    }
    return symbolCache.get(archiveName);
  };

  const coreArchiveName = path.basename(kit.library);
  const coreSymbols = getSymbols(coreArchiveName);
  const hasDuckdbOpen = coreSymbols.some(
    (symbol) => symbol === "_duckdb_open" || symbol === "duckdb_open",
  );
  if (!hasDuckdbOpen) {
    throw new Error(
      `Core DuckDB symbol 'duckdb_open' missing from ${coreArchiveName}`,
    );
  }

  FORBIDDEN_GEOS_HOST_ARCHIVES.forEach((archiveName) => {
    const symbols = getSymbols(archiveName);
    const definesGeos = symbols.some(
      (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
    );
    if (definesGeos) {
      throw new Error(
        `GEOS symbol 'GEOSversion' must not be defined in ${archiveName}; keep GEOS archives separate`,
      );
    }
  });

  const gdalSymbols = getSymbols("libgdal.a");
  const definesXlsx = gdalSymbols.some(
    (symbol) => symbol === "_RegisterOGRXLSX" || symbol === "RegisterOGRXLSX",
  );
  if (definesXlsx) {
    throw new Error(
      "Forbidden GDAL Excel driver symbol 'RegisterOGRXLSX' must not be defined in libgdal.a",
    );
  }

  const loaderSymbols = getSymbols("libduckdb_generated_extension_loader.a");
  const linkedClasses = _extractExtensionClassesFromSymbols(loaderSymbols);
  const allowedClasses = Object.values(REQUIRED_EXTENSION_CLASSES).sort();

  const unexpectedClasses = linkedClasses.filter(
    (className) => !allowedClasses.includes(className),
  );
  if (unexpectedClasses.length > 0) {
    throw new Error(
      `Unexpected extension class(es) linked in extension loader: ${unexpectedClasses.join(", ")}`,
    );
  }

  const missingClasses = allowedClasses.filter(
    (className) => !linkedClasses.includes(className),
  );
  if (missingClasses.length > 0) {
    throw new Error(
      `Missing required extension class(es) in extension loader: ${missingClasses.join(", ")}`,
    );
  }

  const geosSymbols = getSymbols("libgeos_c.a");
  const hasGeosVersion = geosSymbols.some(
    (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
  );
  if (!hasGeosVersion) {
    throw new Error("GEOS C API symbol 'GEOSversion' missing from libgeos_c.a");
  }

  if (typeof expectedGeosCapi === "string" && expectedGeosCapi.length > 0) {
    const actualGeosCapi = inspectGeosCapi(archiveByName["libgeos_c.a"]);
    if (actualGeosCapi !== expectedGeosCapi) {
      throw new Error(
        `GEOS CAPI version mismatch in libgeos_c.a: expected '${expectedGeosCapi}', got '${actualGeosCapi}'`,
      );
    }
  }
}

async function _downloadArchiveDefault(source, destinationPath) {
  const tempPath = `${destinationPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await runCommand(
      "curl",
      ["-fsSL", "--retry", "3", "-o", tempPath, source.url],
      { logPrefix: `curl ${source.name}` },
    );
    const actualSha256 = sha256File(tempPath);
    if (actualSha256 !== source.sha256) {
      throw new Error(
        `Source archive digest mismatch for ${source.name}: expected ${source.sha256}, got ${actualSha256}`,
      );
    }
    fs.renameSync(tempPath, destinationPath);
  } catch (error) {
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
    throw error;
  }
}

async function _acquireAndVerifySources(options) {
  const { inputs, cacheDir, offline, downloadArchive } = options;
  const sourcesDir = path.join(cacheDir, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const verified = {};
  await inputs.sources.reduce(async (previous, source) => {
    await previous;
    const archivePath = path.join(sourcesDir, source.filename);

    if (!fs.existsSync(archivePath)) {
      if (offline) {
        throw new Error(
          `Offline build missing pinned source archive for ${source.name}: ${archivePath}`,
        );
      }
      process.stderr.write(
        `[duckdb-kit] Downloading ${source.name} ${source.version}...\n`,
      );
      await downloadArchive(source, archivePath);
    }

    const actualSha256 = sha256File(archivePath);
    if (actualSha256 !== source.sha256) {
      throw new Error(
        `Source archive digest mismatch for ${source.name} (${source.filename}): expected ${source.sha256}, got ${actualSha256}`,
      );
    }

    if (source.sha512) {
      const actualSha512 = sha512File(archivePath);
      if (actualSha512 !== source.sha512) {
        throw new Error(
          `Source archive SHA-512 digest mismatch for ${source.name} (${source.filename}): expected ${source.sha512}, got ${actualSha512}`,
        );
      }
    }

    verified[source.name] = {
      ...source,
      archivePath,
    };
  }, Promise.resolve());

  return verified;
}

function _makeKitManifest(options) {
  const {
    version,
    target,
    inputDigest,
    artifactDigest,
    kitRoot,
    sourceRoot,
    extensions,
    licenses,
    toolchain,
    build,
  } = options;

  const libDir = path.join(kitRoot, "lib");
  const linkFlags = makeExpectedLinkFlagsFromKitRoot(kitRoot);

  const normalizedLicenses = licenses.map((entry) => {
    const relativePath =
      entry.relativePath ??
      (sourceRoot
        ? path.relative(sourceRoot, entry.path)
        : path.join("licenses", path.basename(entry.path)));
    return {
      name: entry.name,
      version: entry.version,
      license: entry.license,
      path: path.join(kitRoot, relativePath),
    };
  });

  return {
    version,
    target,
    inputDigest,
    artifactDigest,
    includeDir: path.join(kitRoot, "include"),
    library: path.join(libDir, KIT_STATIC_ARCHIVES[0]),
    linkFlags,
    extensions,
    projData: path.join(kitRoot, "share", "proj"),
    licenses: normalizedLicenses,
    sdk: {
      deploymentTarget: toolchain.deploymentTarget,
      macosSdkVersion: toolchain.macosSdkVersion,
      compilerVersion: toolchain.compilerVersion,
    },
    ...(build ? { build } : {}),
  };
}

function _tryRemoveEmptyDir(dirPath) {
  try {
    fs.rmdirSync(dirPath);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    if (error?.code === "ENOTEMPTY" || error?.code === "EEXIST") {
      return false;
    }
    throw error;
  }
}

function _tryUnlinkAgedLockEntry(entryPath, staleLockMs) {
  try {
    const stat = fs.statSync(entryPath);
    if (!stat.isFile()) {
      return false;
    }
    if (Date.now() - stat.mtimeMs >= staleLockMs) {
      fs.rmSync(entryPath, { force: true });
      return true;
    }
    return false;
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    return false;
  }
}

function _tryClearLockEntry(lockDir, entryName, staleLockMs) {
  const entryPath = path.join(lockDir, entryName);
  let rawContent;
  try {
    rawContent = fs.readFileSync(entryPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    return _tryUnlinkAgedLockEntry(entryPath, staleLockMs);
  }

  let owner;
  try {
    owner = JSON.parse(rawContent);
  } catch {
    return _tryUnlinkAgedLockEntry(entryPath, staleLockMs);
  }

  const hasValidPid =
    typeof owner?.pid === "number" &&
    Number.isInteger(owner.pid) &&
    owner.pid > 0;
  if (!hasValidPid) {
    return _tryUnlinkAgedLockEntry(entryPath, staleLockMs);
  }

  if (owner.pid === process.pid) {
    return false;
  }

  try {
    process.kill(owner.pid, 0);
    return false;
  } catch (error) {
    if (error?.code === "ESRCH") {
      fs.rmSync(entryPath, { force: true });
      return true;
    }
    return false;
  }
}

function _tryClearStaleLock(lockDir, staleLockMs = STALE_OWNERLESS_LOCK_MS) {
  let entries;
  try {
    entries = fs.readdirSync(lockDir);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return true;
    }
    throw error;
  }

  if (entries.length === 0) {
    try {
      const stat = fs.statSync(lockDir);
      if (Date.now() - stat.mtimeMs >= staleLockMs) {
        return _tryRemoveEmptyDir(lockDir);
      }
    } catch (error) {
      if (error?.code === "ENOENT") {
        return true;
      }
      throw error;
    }
    return false;
  }

  const clearedAnyEntry = entries.reduce((didClear, entryName) => {
    const entryCleared = _tryClearLockEntry(lockDir, entryName, staleLockMs);
    return didClear || entryCleared;
  }, false);

  if (!clearedAnyEntry) {
    return false;
  }

  return _tryRemoveEmptyDir(lockDir);
}

async function _acquireKeyLock(options) {
  const {
    versionDir,
    lockDir,
    digestPrefix,
    ownerFileName,
    lockToken,
    lockPollMs = LOCK_POLL_MS,
    staleLockMs = STALE_OWNERLESS_LOCK_MS,
    deadlineMs = Date.now() + LOCK_TIMEOUT_MS,
  } = options;

  // Publish a pre-populated sibling directory via atomic rename so no
  // contender can observe a lock directory with a missing or empty owner file.
  const prepDir = path.join(
    versionDir,
    `.lock-prep-${digestPrefix}-${process.pid}-${lockToken}`,
  );
  fs.mkdirSync(prepDir);

  let acquired = false;
  try {
    fs.writeFileSync(
      path.join(prepDir, ownerFileName),
      `${JSON.stringify({ pid: process.pid, token: lockToken, createdAt: Date.now() })}\n`,
      "utf8",
    );
    try {
      fs.renameSync(prepDir, lockDir);
      acquired = true;
    } catch (error) {
      if (error?.code !== "ENOTEMPTY" && error?.code !== "EEXIST") {
        throw error;
      }
    }
  } finally {
    if (!acquired) {
      fs.rmSync(prepDir, { recursive: true, force: true });
    }
  }

  if (acquired) {
    return;
  }

  if (Date.now() > deadlineMs) {
    throw new Error(`Timed out waiting for build lock: ${lockDir}`);
  }

  const cleared = _tryClearStaleLock(lockDir, staleLockMs);
  if (!cleared) {
    await new Promise((resolve) => {
      setTimeout(resolve, lockPollMs);
    });
  } else {
    await Promise.resolve();
  }

  return _acquireKeyLock({
    versionDir,
    lockDir,
    digestPrefix,
    ownerFileName,
    lockToken,
    lockPollMs,
    staleLockMs,
    deadlineMs,
  });
}

function _releaseKeyLock(lockDir, ownerFileName) {
  // Unlink only this holder's unique owner file and remove the lock directory
  // non-recursively so a concurrent winner is never disturbed.
  fs.rmSync(path.join(lockDir, ownerFileName), { force: true });
  _tryRemoveEmptyDir(lockDir);
}

function _removeMatchingSubdirs(parentDir, prefix) {
  if (!fs.existsSync(parentDir)) {
    return;
  }
  fs.readdirSync(parentDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
    .forEach((entry) => {
      fs.rmSync(path.join(parentDir, entry.name), {
        recursive: true,
        force: true,
      });
    });
}

function _readAndValidateCachedKit(finalKitDir, finalKitJsonPath, options) {
  if (!fs.existsSync(finalKitJsonPath)) {
    throw new Error(
      `Damaged cache entry missing kit.json digest manifest: ${finalKitDir}`,
    );
  }
  let cachedKit;
  try {
    cachedKit = JSON.parse(fs.readFileSync(finalKitJsonPath, "utf8"));
  } catch (error) {
    throw new Error(
      `Damaged cache entry with unreadable kit.json digest manifest: ${error.message}`,
    );
  }
  return validateKit(cachedKit, options);
}

/**
 * Validates a native DuckDB kit manifest and its on-disk artifacts.
 *
 * Checks schema, SDK metadata, allowed extensions, target triple, path
 * containment, exact ordered static archive linkFlags, complete non-empty
 * license notices, Mach-O architectures, defined symbols (including absence of
 * GDAL XLSX and separate GEOS archives), embedded GEOS CAPI version, and the
 * artifact digest. Use before consuming any cached or freshly staged kit.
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

  _assertKitSchema(kit);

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

  const resolvedInputs = expectedInputs ?? _loadDefaultInputs();
  const resolvedDeploymentTarget =
    expectedDeploymentTarget ?? resolvedInputs.deploymentTarget ?? "15.0";
  _assertKitSdk(kit, {
    expectedDeploymentTarget: resolvedDeploymentTarget,
    expectedSdk,
  });

  _assertAllowedExtensions(kit.extensions);

  const derivedKitDir = path.resolve(path.dirname(path.dirname(kit.library)));
  if (expectedKitDir) {
    const resolvedExpectedKitDir = path.resolve(expectedKitDir);
    if (derivedKitDir !== resolvedExpectedKitDir) {
      throw new Error(
        `Kit directory mismatch: manifest library resides in '${derivedKitDir}', outside expected kit directory '${resolvedExpectedKitDir}'`,
      );
    }
  }

  const kitDir = expectedKitDir ? path.resolve(expectedKitDir) : derivedKitDir;
  _assertKitContainment(kit, kitDir);
  _assertLinkFlagsAndArchives(kit, kitDir);
  _assertKitLicenses(kit, kitDir, resolvedInputs);
  _assertKitFilesystem(kit);
  _assertKitContainment(kit, kitDir);

  const actualArtifactDigest = _makeArtifactDigest(kitDir);
  if (actualArtifactDigest !== kit.artifactDigest) {
    throw new Error(
      `Artifact digest mismatch for cached kit at ${kitDir}: expected ${kit.artifactDigest}, got ${actualArtifactDigest}`,
    );
  }

  _assertKitArchitectures(kit, targetConfig, inspectArchs);

  const resolvedExpectedGeosCapi =
    expectedGeosCapi !== undefined
      ? expectedGeosCapi
      : resolvedInputs.sources?.find((source) => source.name === "geos")
          ?.capiVersion;

  _assertKitSymbols(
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

  const expectedKitDir = path.dirname(manifestPath);
  return validateKit(parsed, {
    ...options,
    expectedKitDir,
  });
}

/**
 * Builds or reuses a verified target-specific native DuckDB and spatial kit.
 *
 * Verifies pinned source SHA-256 and SHA-512 digests, checks the target cache,
 * serializes overlapping same-key builds via a cache lock, builds offline into
 * a private scratch and staging directory on a miss, validates every output,
 * records build timing metadata, and publishes atomically to `kit.json`.
 */
export async function buildKit(options) {
  const {
    target,
    cacheDir = DEFAULT_CACHE_DIR,
    inputsPath = DEFAULT_INPUTS_PATH,
    extensionsCmakePath = DEFAULT_EXTENSIONS_CMAKE_PATH,
    offline = false,
    cacheOnly = false,
    keepWorkDir = false,
    lockPollMs = LOCK_POLL_MS,
    staleLockMs = STALE_OWNERLESS_LOCK_MS,
    recipeModuleDir = MODULE_DIR,
    recipeSha256Override,
    targetConfigOverride,
    inputsOverride,
    toolchainOverride,
    buildRunner = buildNativeKit,
    downloadArchive = _downloadArchiveDefault,
    inspectArchs = inspectMachOArchs,
    inspectSymbols = inspectDefinedSymbols,
    inspectGeosCapi = extractGeosCapiVersionFromArchive,
  } = options ?? {};

  const targetConfig = targetConfigOverride ?? getTargetConfigFromTarget(target);
  const resolvedCacheDir = path.resolve(cacheDir);
  const inputs =
    inputsOverride ?? JSON.parse(fs.readFileSync(inputsPath, "utf8"));
  const buildOptions = _normalizeBuildOptions(inputs.buildOptions);

  const duckdbCommit = _getVerifiedSourceRef(inputs, "duckdb", "duckdbCommit");
  const spatialCommit = _getVerifiedSourceRef(
    inputs,
    "duckdb-spatial",
    "spatialCommit",
  );

  if (!fs.existsSync(extensionsCmakePath)) {
    if (buildRunner === buildNativeKit) {
      throw new Error(
        `Missing required extensions CMake configuration file: ${extensionsCmakePath}`,
      );
    }
  }

  const deploymentTarget = inputs.deploymentTarget ?? "15.0";
  const toolchain = toolchainOverride ?? detectToolchain(deploymentTarget);
  const extensionsCmakeSha256 = fs.existsSync(extensionsCmakePath)
    ? sha256File(extensionsCmakePath)
    : sha256Buffer(Buffer.from("", "utf8"));
  const recipeSha256 =
    recipeSha256Override ?? getRecipeSha256(inputs, recipeModuleDir);

  const inputDigest = _makeInputDigest({
    target,
    targetConfig,
    deploymentTarget,
    toolchain,
    extensionsCmakeSha256,
    recipeSha256,
    inputs,
    buildOptions,
    recipeModuleDir,
  });

  const versionDir = path.join(resolvedCacheDir, target, inputs.duckdbVersion);
  const finalKitDir = path.join(versionDir, inputDigest);
  const finalKitJsonPath = path.join(finalKitDir, "kit.json");

  const expectedSdk = {
    deploymentTarget: toolchain.deploymentTarget,
    macosSdkVersion: toolchain.macosSdkVersion,
    compilerVersion: toolchain.compilerVersion,
  };
  const sharedValidateOptions = {
    expectedTarget: target,
    expectedInputDigest: inputDigest,
    expectedKitDir: finalKitDir,
    expectedInputs: inputs,
    expectedDeploymentTarget: deploymentTarget,
    expectedSdk,
    inspectArchs,
    inspectSymbols,
    inspectGeosCapi,
  };

  if (fs.existsSync(finalKitDir)) {
    return _readAndValidateCachedKit(
      finalKitDir,
      finalKitJsonPath,
      sharedValidateOptions,
    );
  }

  if (cacheOnly) {
    throw new Error(`Cached kit not found for ${target} (${inputDigest})`);
  }

  fs.mkdirSync(versionDir, { recursive: true });
  const digestPrefix = inputDigest.slice(0, 12);
  const lockDir = path.join(versionDir, `.lock-${inputDigest}`);
  const lockToken = crypto.randomBytes(8).toString("hex");
  const ownerFileName = `owner-${process.pid}-${lockToken}.json`;

  await _acquireKeyLock({
    versionDir,
    lockDir,
    digestPrefix,
    ownerFileName,
    lockToken,
    lockPollMs,
    staleLockMs,
  });

  try {
    if (fs.existsSync(finalKitDir)) {
      return _readAndValidateCachedKit(
        finalKitDir,
        finalKitJsonPath,
        sharedValidateOptions,
      );
    }

    const workParentDir = path.join(
      resolvedCacheDir,
      "work",
      target,
      inputs.duckdbVersion,
    );
    if (!keepWorkDir) {
      _removeMatchingSubdirs(versionDir, `.staging-${digestPrefix}-`);
      _removeMatchingSubdirs(workParentDir, `work-${digestPrefix}-`);
    }

    const verifiedSources = await _acquireAndVerifySources({
      inputs,
      cacheDir: resolvedCacheDir,
      offline,
      downloadArchive,
    });

    const nonce = crypto.randomBytes(6).toString("hex");
    const stagingDir = path.join(
      versionDir,
      `.staging-${digestPrefix}-${process.pid}-${nonce}`,
    );
    const workDir = path.join(
      workParentDir,
      `work-${digestPrefix}-${process.pid}-${nonce}`,
    );

    fs.mkdirSync(stagingDir, { recursive: true });

    try {
      const buildStart = performance.now();
      const jobs = Math.max(1, os.cpus().length);

      const buildOutput = await buildRunner({
        target,
        targetConfig,
        toolchain,
        sources: verifiedSources,
        extensionsCmakePath,
        workDir,
        stagingDir,
        inputDigest,
        inputs,
        buildOptions,
        duckdbCommit,
        spatialCommit,
      });

      const buildMetadata = {
        durationMs: Math.round(performance.now() - buildStart),
        jobs,
        loadAverage: Number(os.loadavg()[0].toFixed(2)),
      };

      const artifactDigest = _makeArtifactDigest(stagingDir);
      const stagedManifest = _makeKitManifest({
        version: inputs.duckdbVersion,
        target,
        inputDigest,
        artifactDigest,
        kitRoot: stagingDir,
        sourceRoot: stagingDir,
        extensions: buildOutput.extensions,
        licenses: buildOutput.licenses,
        toolchain,
        build: buildMetadata,
      });

      fs.writeFileSync(
        path.join(stagingDir, "kit.json"),
        `${JSON.stringify(stagedManifest, null, 2)}\n`,
        "utf8",
      );

      validateKit(stagedManifest, {
        ...sharedValidateOptions,
        expectedKitDir: stagingDir,
      });

      const finalManifest = _makeKitManifest({
        version: inputs.duckdbVersion,
        target,
        inputDigest,
        artifactDigest,
        kitRoot: finalKitDir,
        sourceRoot: stagingDir,
        extensions: buildOutput.extensions,
        licenses: buildOutput.licenses,
        toolchain,
        build: buildMetadata,
      });

      fs.writeFileSync(
        path.join(stagingDir, "kit.json"),
        `${JSON.stringify(finalManifest, null, 2)}\n`,
        "utf8",
      );

      try {
        fs.renameSync(stagingDir, finalKitDir);
      } catch (renameError) {
        if (
          (renameError?.code === "EEXIST" ||
            renameError?.code === "ENOTEMPTY") &&
          fs.existsSync(finalKitJsonPath)
        ) {
          return _readAndValidateCachedKit(
            finalKitDir,
            finalKitJsonPath,
            sharedValidateOptions,
          );
        }
        throw renameError;
      }

      return _readAndValidateCachedKit(
        finalKitDir,
        finalKitJsonPath,
        sharedValidateOptions,
      );
    } finally {
      if (fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      }
      if (!keepWorkDir && fs.existsSync(workDir)) {
        fs.rmSync(workDir, { recursive: true, force: true });
      }
    }
  } finally {
    _releaseKeyLock(lockDir, ownerFileName);
  }
}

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

async function _main() {
  const args = _parseCliArgs(process.argv.slice(2));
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

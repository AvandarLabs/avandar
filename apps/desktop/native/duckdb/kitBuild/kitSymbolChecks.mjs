/**
 * License, filesystem, Mach-O architecture, and defined-symbol validators
 * called by `validateKit`.
 */
import fs from "node:fs";
import path from "node:path";
import {
  FORBIDDEN_GEOS_HOST_ARCHIVES,
  getExpectedLicenseEntriesFromInputs,
  REQUIRED_EXTENSION_CLASSES,
} from "../recipeHelpers.mjs";
import { getExtensionClassesFromSymbols } from "../toolchainHelpers.mjs";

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

/**
 * Verifies that every manifest path (`library`, `includeDir`, `projData`,
 * static archives, and license files) stays contained inside `kitDir`. Called
 * by `validateKit`.
 */
export function assertKitContainment(kit, kitDir) {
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

/**
 * Verifies that `kit.licenses` matches every expected top-level and vendored
 * notice from `expectedInputs` with exact version, license ID, and path.
 * Called by `validateKit`.
 */
export function assertKitLicenses(kit, kitDir, expectedInputs) {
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

/**
 * Verifies that required headers, `proj.db`, static archives, and non-empty
 * license files exist on disk. Called by `validateKit`.
 */
export function assertKitFilesystem(kit) {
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

/**
 * Verifies that every static archive in `kit` matches the single Mach-O
 * architecture for `targetConfig`. Called by `validateKit`.
 */
export function assertKitArchitectures(kit, targetConfig, inspectArchs) {
  _getArchivePathsFromKit(kit).forEach((archivePath) => {
    const archs = inspectArchs(archivePath);
    if (archs.length !== 1 || archs[0] !== targetConfig.lipoArch) {
      throw new Error(
        `Target architecture mismatch for ${path.basename(archivePath)}: expected '${targetConfig.lipoArch}' for target '${kit.target}', got '${archs.join(" ")}'`,
      );
    }
  });
}

function _assertExtensionLoaderSymbols(loaderSymbols) {
  const linkedClasses = getExtensionClassesFromSymbols(loaderSymbols);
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
}

/**
 * Verifies defined symbols across `kit` static archives (core DuckDB entry
 * point, GEOS separation, absence of GDAL XLSX, exact extension loader
 * classes, and embedded GEOS CAPI version). Called by `validateKit`.
 */
export function assertKitSymbols(
  kit,
  inspectSymbols,
  inspectGeosCapi,
  expectedGeosCapi,
) {
  const archiveByName = Object.fromEntries(
    _getArchivePathsFromKit(kit).map((archivePath) => [
      path.basename(archivePath),
      archivePath,
    ]),
  );
  const symbolCache = new Map();
  const getSymbols = (archiveName) => {
    if (!symbolCache.has(archiveName)) {
      symbolCache.set(archiveName, inspectSymbols(archiveByName[archiveName]));
    }
    return symbolCache.get(archiveName);
  };

  const coreArchiveName = path.basename(kit.library);
  const hasDuckdbOpen = getSymbols(coreArchiveName).some(
    (symbol) => symbol === "_duckdb_open" || symbol === "duckdb_open",
  );
  if (!hasDuckdbOpen) {
    throw new Error(
      `Core DuckDB symbol 'duckdb_open' missing from ${coreArchiveName}`,
    );
  }

  FORBIDDEN_GEOS_HOST_ARCHIVES.forEach((archiveName) => {
    const definesGeos = getSymbols(archiveName).some(
      (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
    );
    if (definesGeos) {
      throw new Error(
        `GEOS symbol 'GEOSversion' must not be defined in ${archiveName}; keep GEOS archives separate`,
      );
    }
  });

  const definesXlsx = getSymbols("libgdal.a").some(
    (symbol) => symbol === "_RegisterOGRXLSX" || symbol === "RegisterOGRXLSX",
  );
  if (definesXlsx) {
    throw new Error(
      "Forbidden GDAL Excel driver symbol 'RegisterOGRXLSX' must not be defined in libgdal.a",
    );
  }

  _assertExtensionLoaderSymbols(
    getSymbols("libduckdb_generated_extension_loader.a"),
  );

  const hasGeosVersion = getSymbols("libgeos_c.a").some(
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

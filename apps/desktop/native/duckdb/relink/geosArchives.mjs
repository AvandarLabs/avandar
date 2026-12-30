/**
 * GEOS static archive discovery, validation, and digest computation for LGPL
 * relinking workflows.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  inspectDefinedSymbols,
  inspectMachOArchs,
  sha256Buffer,
  sha256File,
} from "../toolchainHelpers.mjs";

function _sortSelectedPaths(paths) {
  return paths
    .filter((entry) => entry !== undefined)
    .sort((left, right) =>
      path.basename(left).localeCompare(path.basename(right)),
    );
}

function _locateGeosArchivesInDir(fullPath) {
  const candidateDirs = [fullPath, path.join(fullPath, "lib")];
  const matchedDir = candidateDirs.find(
    (dir) =>
      fs.existsSync(path.join(dir, "libgeos_c.a")) ||
      fs.existsSync(path.join(dir, "libgeos.a")),
  );
  if (!matchedDir) {
    throw new Error(
      `Replacement GEOS directory contains neither libgeos_c.a nor libgeos.a: ${fullPath}`,
    );
  }
  const candidateC = path.join(matchedDir, "libgeos_c.a");
  const candidateCpp = path.join(matchedDir, "libgeos.a");
  const geosCPath = fs.existsSync(candidateC) ? candidateC : undefined;
  const geosCppPath = fs.existsSync(candidateCpp) ? candidateCpp : undefined;
  return {
    geosCPath,
    geosCppPath,
    mergedPath: undefined,
    selectedPaths: _sortSelectedPaths([geosCppPath, geosCPath]),
  };
}

function _locateGeosArchivesFromFile(fullPath) {
  const baseName = path.basename(fullPath);
  const parentDir = path.dirname(fullPath);
  const siblingC = path.join(parentDir, "libgeos_c.a");
  const siblingCpp = path.join(parentDir, "libgeos.a");

  if (baseName === "libgeos_c.a") {
    const geosCppPath = fs.existsSync(siblingCpp) ? siblingCpp : undefined;
    return {
      geosCPath: fullPath,
      geosCppPath,
      mergedPath: undefined,
      selectedPaths: _sortSelectedPaths([fullPath, geosCppPath]),
    };
  }
  if (baseName === "libgeos.a") {
    const geosCPath = fs.existsSync(siblingC) ? siblingC : undefined;
    return {
      geosCPath,
      geosCppPath: fullPath,
      mergedPath: undefined,
      selectedPaths: _sortSelectedPaths([fullPath, geosCPath]),
    };
  }

  const symbols = inspectDefinedSymbols(fullPath);
  const hasGeosC = symbols.some(
    (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
  );
  const hasGeosCpp = symbols.some((symbol) => /^_?_ZN4geos/.test(symbol));

  if (hasGeosC && hasGeosCpp) {
    return {
      geosCPath: fullPath,
      geosCppPath: fullPath,
      mergedPath: fullPath,
      selectedPaths: [fullPath],
    };
  }
  if (hasGeosC) {
    const geosCppPath = fs.existsSync(siblingCpp) ? siblingCpp : undefined;
    return {
      geosCPath: fullPath,
      geosCppPath,
      mergedPath: undefined,
      selectedPaths: _sortSelectedPaths([fullPath, geosCppPath]),
    };
  }
  if (hasGeosCpp) {
    const geosCPath = fs.existsSync(siblingC) ? siblingC : undefined;
    return {
      geosCPath,
      geosCppPath: fullPath,
      mergedPath: undefined,
      selectedPaths: _sortSelectedPaths([fullPath, geosCPath]),
    };
  }

  throw new Error(
    `Replacement GEOS archive does not define GEOS C or C++ symbols: ${fullPath}`,
  );
}

/**
 * Resolves a replacement GEOS archive file or directory into its `libgeos_c.a`,
 * `libgeos.a`, or merged archive paths. Called by `getGeosDigestFromPath` and
 * `relink`.
 */
export function locateGeosArchives(geosLibrary) {
  if (typeof geosLibrary !== "string" || geosLibrary.trim().length === 0) {
    throw new Error("geosLibrary path must be a non-empty string");
  }
  const fullPath = path.resolve(geosLibrary);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Replacement GEOS path does not exist: ${fullPath}`);
  }
  const stat = fs.statSync(fullPath);
  if (stat.isDirectory()) {
    return _locateGeosArchivesInDir(fullPath);
  }
  if (!stat.isFile()) {
    throw new Error(
      `Replacement GEOS path must be a static archive file or directory: ${fullPath}`,
    );
  }
  return _locateGeosArchivesFromFile(fullPath);
}

/**
 * Computes a deterministic SHA-256 digest over one or more GEOS static
 * archives sorted by basename. Called by `getGeosDigestFromPath` and `relink`.
 */
export function computeArchivesDigest(archivePaths) {
  if (archivePaths.length === 1) {
    return sha256File(archivePaths[0]);
  }
  const hash = crypto.createHash("sha256");
  _sortSelectedPaths(archivePaths).forEach((archivePath) => {
    const bytes = fs.readFileSync(archivePath);
    hash.update(
      `${path.basename(archivePath)}\0${bytes.length}\0${sha256Buffer(bytes)}\n`,
    );
  });
  return hash.digest("hex");
}

function _assertGeosArchiveArch(archivePath, expectedArch, target) {
  const archs = inspectMachOArchs(archivePath);
  if (archs.length !== 1 || archs[0] !== expectedArch) {
    throw new Error(
      `Replacement GEOS architecture mismatch for ${path.basename(archivePath)}: expected '${expectedArch}' for target '${target}', got '${archs.join(" ")}'`,
    );
  }
}

/**
 * Verifies that the effective GEOS C and C++ archives match `expectedArch` and
 * export required GEOS C and C++ symbols. Called by `buildGeosFromSource` and
 * `relink`.
 */
export function assertValidGeosArchivePair(options) {
  const { effectiveGeosCPath, effectiveGeosCppPath, expectedArch, target } =
    options;
  _assertGeosArchiveArch(effectiveGeosCPath, expectedArch, target);
  if (effectiveGeosCppPath !== effectiveGeosCPath) {
    _assertGeosArchiveArch(effectiveGeosCppPath, expectedArch, target);
  }

  const cSymbols = inspectDefinedSymbols(effectiveGeosCPath);
  if (
    !cSymbols.some(
      (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
    )
  ) {
    throw new Error(
      `Replacement GEOS C archive is missing GEOSversion symbol: ${effectiveGeosCPath}`,
    );
  }

  const cppSymbols =
    effectiveGeosCppPath === effectiveGeosCPath
      ? cSymbols
      : inspectDefinedSymbols(effectiveGeosCppPath);
  if (!cppSymbols.some((symbol) => /^_?_ZN4geos/.test(symbol))) {
    throw new Error(
      `Replacement GEOS C++ archive is missing GEOS symbols: ${effectiveGeosCppPath}`,
    );
  }
}

/**
 * Computes the deterministic SHA-256 digest of a replacement GEOS static
 * archive or directory containing `libgeos_c.a` and `libgeos.a`.
 *
 * Use to compare expected replacement archive inputs against the digest
 * returned by `linkedGeos` after relinking a desktop binary.
 */
export function getGeosDigestFromPath(geosLibrary) {
  const located = locateGeosArchives(geosLibrary);
  return computeArchivesDigest(located.selectedPaths);
}

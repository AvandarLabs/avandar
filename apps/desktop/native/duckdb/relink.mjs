import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  buildKit,
  DEFAULT_CACHE_DIR,
  DEFAULT_INPUTS_PATH,
  loadAndValidateKitFromPath,
  SUPPORTED_TARGETS,
  validateKit,
} from "./build.mjs";
import {
  compileProbe,
  DEFAULT_PROBE_SOURCE_PATH,
  getCliPathsFromArgv,
  makeSafeDiagnosticValue,
  sanitizeDiagnosticText,
  signAndInspectProbe,
} from "./probeRunnerHelpers.mjs";
import {
  makeBuildEnvFromHost,
  makeGeosCmakeArgs,
  writePrefixMapCmakeFile,
} from "./recipeHelpers.mjs";
import {
  detectToolchain,
  extractGeosCapiVersionFromArchive,
  GEOS_CAPI_VERSION_EXACT,
  getTargetConfigFromTarget,
  inspectDefinedSymbols,
  inspectLinkedDylibs,
  inspectMachOArchs,
  runCommand,
  sha256Buffer,
  sha256File,
  sha512File,
} from "./toolchainHelpers.mjs";
import {
  DEFAULT_REFERENCE_PATH,
  runSignedProbeVerification,
} from "./verify.mjs";

const PROVENANCE_SEGMENT = "__TEXT";
const PROVENANCE_SECTION = "__geos_prov";
const PROVENANCE_SCHEMA_VERSION = 1;

const REQUIRED_LINKED_GEOS_SYMBOLS = [
  "_GEOSversion",
  "_GEOS_init_r",
  "_GEOSBuffer_r",
  "_GEOSIntersects_r",
];

const LOAD_STATIC_EXTENSION_PATTERN =
  /^_?_ZN6duckdb6DuckDB19LoadStaticExtensionINS_(\d+)([A-Za-z0-9_]+)EEEvv$/;

const EXTENSION_LOAD_PATTERN =
  /^_?_ZN6duckdb(\d+)([A-Za-z0-9_]+)4LoadERNS_15ExtensionLoaderE$/;

const EMBEDDED_VERSION_PATTERNS = {
  "libduckdb_static.a": /^v(\d+\.\d+\.\d+)$/gm,
  "libexpat.a": /^expat_(\d+\.\d+\.\d+)$/m,
  "libz.a": /deflate (\d+\.\d+\.\d+)/,
  "libgdal.a": /^(3\.\d+\.\d+)$/m,
  "libproj.a": /^Rel\. (\d+\.\d+\.\d+),/m,
  "libgeos_c.a": /^(\d+\.\d+\.\d+[A-Za-z0-9._+-]*-CAPI-\d+\.\d+\.\d+)$/m,
  "libsqlite3.a": /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d [0-9a-f]{64})$/m,
};

function _compareSemver(left, right) {
  const leftParts = left.split(".").map((token) => Number(token));
  const rightParts = right.split(".").map((token) => Number(token));
  return (
    leftParts[0] - rightParts[0] ||
    leftParts[1] - rightParts[1] ||
    leftParts[2] - rightParts[2]
  );
}

function _listArchiveMembers(archivePath) {
  const raw = execFileSync("ar", ["-t", archivePath], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("__.SYMDEF"))
    .sort();
}

function _extractEmbeddedVersionFromArchive(archiveName, archivePath) {
  const pattern = EMBEDDED_VERSION_PATTERNS[archiveName];
  if (!pattern) {
    return null;
  }

  const rawStrings = execFileSync("strings", ["-a", archivePath], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });

  if (archiveName === "libduckdb_static.a") {
    const matches = [
      ...new Set(Array.from(rawStrings.matchAll(pattern), (entry) => entry[1])),
    ].sort(_compareSemver);
    if (matches.length === 0) {
      throw new Error(
        `Missing embedded DuckDB version string in ${archiveName}`,
      );
    }
    return matches[matches.length - 1];
  }

  const match = rawStrings.match(pattern);
  if (!match) {
    throw new Error(`Missing embedded version string in ${archiveName}`);
  }
  return match[1];
}

function _extractExtensionClassesFromArchive(archivePath) {
  const symbols = inspectDefinedSymbols(archivePath);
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

function _readMachOSection(binaryPath, segmentName, sectionName) {
  const otoolLoad = execFileSync("otool", ["-l", binaryPath], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });

  const blocks = otoolLoad.split(/\nSection\n/);
  const matchedBlock = blocks.slice(1).find((block) => {
    const sectMatch = block.match(/^\s*sectname\s+(\S+)/m);
    const segMatch = block.match(/^\s*segname\s+(\S+)/m);
    return sectMatch?.[1] === sectionName && segMatch?.[1] === segmentName;
  });

  if (!matchedBlock) {
    return undefined;
  }

  const sizeMatch = matchedBlock.match(/^\s*size\s+0x([0-9a-fA-F]+)/m);
  const offsetMatch = matchedBlock.match(/^\s*offset\s+(\d+)/m);
  if (!sizeMatch || !offsetMatch) {
    throw new Error(
      `Malformed Mach-O section metadata for ${segmentName},${sectionName} in ${binaryPath}`,
    );
  }

  const size = Number.parseInt(sizeMatch[1], 16);
  const offset = Number.parseInt(offsetMatch[1], 10);
  const buffer = Buffer.alloc(size);
  const fd = fs.openSync(binaryPath, "r");
  try {
    const bytesRead = fs.readSync(fd, buffer, 0, size, offset);
    if (bytesRead !== size) {
      throw new Error(
        `Truncated Mach-O section ${segmentName},${sectionName}: expected ${size} bytes, read ${bytesRead}`,
      );
    }
  } finally {
    fs.closeSync(fd);
  }

  return buffer;
}

function _locateGeosArchives(geosLibrary) {
  if (typeof geosLibrary !== "string" || geosLibrary.trim().length === 0) {
    throw new Error("geosLibrary path must be a non-empty string");
  }

  const fullPath = path.resolve(geosLibrary);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Replacement GEOS path does not exist: ${fullPath}`);
  }

  const stat = fs.statSync(fullPath);
  if (stat.isDirectory()) {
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
    const selectedPaths = [geosCppPath, geosCPath]
      .filter((entry) => entry !== undefined)
      .sort((left, right) =>
        path.basename(left).localeCompare(path.basename(right)),
      );

    return {
      geosCPath,
      geosCppPath,
      mergedPath: undefined,
      selectedPaths,
    };
  }

  if (!stat.isFile()) {
    throw new Error(
      `Replacement GEOS path must be a static archive file or directory: ${fullPath}`,
    );
  }

  const baseName = path.basename(fullPath);
  const parentDir = path.dirname(fullPath);

  if (baseName === "libgeos_c.a") {
    const siblingCpp = path.join(parentDir, "libgeos.a");
    const geosCppPath = fs.existsSync(siblingCpp) ? siblingCpp : undefined;
    const selectedPaths = [fullPath, geosCppPath]
      .filter((entry) => entry !== undefined)
      .sort((left, right) =>
        path.basename(left).localeCompare(path.basename(right)),
      );
    return {
      geosCPath: fullPath,
      geosCppPath,
      mergedPath: undefined,
      selectedPaths,
    };
  }

  if (baseName === "libgeos.a") {
    const siblingC = path.join(parentDir, "libgeos_c.a");
    const geosCPath = fs.existsSync(siblingC) ? siblingC : undefined;
    const selectedPaths = [fullPath, geosCPath]
      .filter((entry) => entry !== undefined)
      .sort((left, right) =>
        path.basename(left).localeCompare(path.basename(right)),
      );
    return {
      geosCPath,
      geosCppPath: fullPath,
      mergedPath: undefined,
      selectedPaths,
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
    const siblingCpp = path.join(parentDir, "libgeos.a");
    const geosCppPath = fs.existsSync(siblingCpp) ? siblingCpp : undefined;
    const selectedPaths = [fullPath, geosCppPath]
      .filter((entry) => entry !== undefined)
      .sort((left, right) =>
        path.basename(left).localeCompare(path.basename(right)),
      );
    return {
      geosCPath: fullPath,
      geosCppPath,
      mergedPath: undefined,
      selectedPaths,
    };
  }
  if (hasGeosCpp) {
    const siblingC = path.join(parentDir, "libgeos_c.a");
    const geosCPath = fs.existsSync(siblingC) ? siblingC : undefined;
    const selectedPaths = [fullPath, geosCPath]
      .filter((entry) => entry !== undefined)
      .sort((left, right) =>
        path.basename(left).localeCompare(path.basename(right)),
      );
    return {
      geosCPath,
      geosCppPath: fullPath,
      mergedPath: undefined,
      selectedPaths,
    };
  }

  throw new Error(
    `Replacement GEOS archive does not define GEOS C or C++ symbols: ${fullPath}`,
  );
}

function _computeArchivesDigest(archivePaths) {
  if (archivePaths.length === 1) {
    return sha256File(archivePaths[0]);
  }
  const hash = crypto.createHash("sha256");
  [...archivePaths]
    .sort((left, right) =>
      path.basename(left).localeCompare(path.basename(right)),
    )
    .forEach((archivePath) => {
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

function _assertValidGeosArchivePair(options) {
  const { effectiveGeosCPath, effectiveGeosCppPath, expectedArch, target } =
    options;

  _assertGeosArchiveArch(effectiveGeosCPath, expectedArch, target);
  if (effectiveGeosCppPath !== effectiveGeosCPath) {
    _assertGeosArchiveArch(effectiveGeosCppPath, expectedArch, target);
  }

  const cSymbols = inspectDefinedSymbols(effectiveGeosCPath);
  const hasGeosVersion = cSymbols.some(
    (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
  );
  if (!hasGeosVersion) {
    throw new Error(
      `Replacement GEOS C archive is missing GEOSversion symbol: ${effectiveGeosCPath}`,
    );
  }

  const cppSymbols =
    effectiveGeosCppPath === effectiveGeosCPath
      ? cSymbols
      : inspectDefinedSymbols(effectiveGeosCppPath);
  const hasGeosCpp = cppSymbols.some((symbol) => /^_?_ZN4geos/.test(symbol));
  if (!hasGeosCpp) {
    throw new Error(
      `Replacement GEOS C++ archive is missing GEOS symbols: ${effectiveGeosCppPath}`,
    );
  }
}

function _buildRelinkedKit(kit, locatedGeos) {
  const originalGeosC = kit.linkFlags.find(
    (flag) => path.basename(flag) === "libgeos_c.a",
  );
  const originalGeosCpp = kit.linkFlags.find(
    (flag) => path.basename(flag) === "libgeos.a",
  );
  if (!originalGeosC || !originalGeosCpp) {
    throw new Error(
      "Kit manifest linkFlags must declare separate libgeos_c.a and libgeos.a archives",
    );
  }

  const effectiveGeosCPath = locatedGeos.geosCPath ?? originalGeosC;
  const effectiveGeosCppPath = locatedGeos.geosCppPath ?? originalGeosCpp;

  const updatedFlags = locatedGeos.mergedPath
    ? kit.linkFlags.reduce((acc, flag) => {
        const base = path.basename(flag);
        if (base === "libgeos_c.a") {
          return [...acc, locatedGeos.mergedPath];
        }
        if (base === "libgeos.a") {
          return acc;
        }
        return [...acc, flag];
      }, [])
    : kit.linkFlags.map((flag) => {
        const base = path.basename(flag);
        if (base === "libgeos_c.a" && locatedGeos.geosCPath) {
          return locatedGeos.geosCPath;
        }
        if (base === "libgeos.a" && locatedGeos.geosCppPath) {
          return locatedGeos.geosCppPath;
        }
        return flag;
      });

  return {
    relinkKit: {
      ...kit,
      linkFlags: updatedFlags,
    },
    originalGeosC,
    originalGeosCpp,
    effectiveGeosCPath,
    effectiveGeosCppPath,
  };
}

function _verifyLinkMap(mapText, options) {
  const { replacedArchives, disallowedOriginals, effectiveGeosCPath } = options;

  const lines = mapText.split(/\r?\n/);
  const objectFilesStart = lines.findIndex(
    (line) => line.trim() === "# Object files:",
  );
  const sectionsStart = lines.findIndex(
    (line) => line.trim() === "# Sections:",
  );
  const symbolsStart = lines.findIndex((line) => line.trim() === "# Symbols:");

  if (objectFilesStart === -1 || symbolsStart === -1) {
    throw new Error(
      "Linker map is missing expected Object files or Symbols sections",
    );
  }

  const objectFilesEnd =
    sectionsStart > objectFilesStart ? sectionsStart : symbolsStart;
  const archiveByFileIndex = new Map();
  const memberCountByRealPath = new Map();

  lines.slice(objectFilesStart + 1, objectFilesEnd).forEach((line) => {
    const match = line.match(
      /^\[\s*(\d+)\]\s+(.+?\.a)(?:\[\d+\])?\(([^)]+)\)\s*$/,
    );
    if (!match) {
      return;
    }
    const fileIndex = Number.parseInt(match[1], 10);
    const rawArchivePath = match[2].trim();
    const realArchivePath = fs.existsSync(rawArchivePath)
      ? fs.realpathSync(rawArchivePath)
      : path.resolve(rawArchivePath);
    archiveByFileIndex.set(fileIndex, realArchivePath);
    memberCountByRealPath.set(
      realArchivePath,
      (memberCountByRealPath.get(realArchivePath) ?? 0) + 1,
    );
  });

  replacedArchives.forEach((archivePath) => {
    const realPath = fs.realpathSync(archivePath);
    const linkedMembers = memberCountByRealPath.get(realPath) ?? 0;
    if (linkedMembers === 0) {
      throw new Error(
        `Linker map shows zero object members linked from replacement GEOS archive: ${archivePath}`,
      );
    }
  });

  disallowedOriginals.forEach((originalPath) => {
    const realOriginal = fs.realpathSync(originalPath);
    const leakedMembers = memberCountByRealPath.get(realOriginal) ?? 0;
    if (leakedMembers > 0) {
      throw new Error(
        `Linker map unexpectedly linked ${leakedMembers} object member(s) from original kit GEOS archive: ${originalPath}`,
      );
    }
  });

  const geosVersionLine = lines
    .slice(symbolsStart + 1)
    .find((line) => /\s_GEOSversion$/.test(line.trim()));
  if (!geosVersionLine) {
    throw new Error("Linker map is missing _GEOSversion symbol entry");
  }

  const symbolMatch = geosVersionLine.match(
    /^0x[0-9a-fA-F]+\s+0x[0-9a-fA-F]+\s+\[\s*(\d+)\]\s+(.+)$/,
  );
  if (!symbolMatch) {
    throw new Error(
      `Unable to parse _GEOSversion linker map entry: ${geosVersionLine}`,
    );
  }

  const geosVersionFileIndex = Number.parseInt(symbolMatch[1], 10);
  const actualGeosCRealPath = archiveByFileIndex.get(geosVersionFileIndex);
  const expectedGeosCRealPath = fs.realpathSync(effectiveGeosCPath);
  if (actualGeosCRealPath !== expectedGeosCRealPath) {
    throw new Error(
      `Symbol _GEOSversion was linked from '${actualGeosCRealPath ?? "unknown"}' instead of '${expectedGeosCRealPath}'`,
    );
  }
}

function _publishBinaryAtomically(stagedBinaryPath, outputPath) {
  const createdOutDir = outputPath
    ? undefined
    : fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-relink-out-"));
  const finalBinaryPath = outputPath
    ? path.resolve(outputPath)
    : path.join(createdOutDir, path.basename(stagedBinaryPath));

  try {
    fs.mkdirSync(path.dirname(finalBinaryPath), { recursive: true });
    try {
      fs.renameSync(stagedBinaryPath, finalBinaryPath);
    } catch (error) {
      if (error?.code !== "EXDEV") {
        throw error;
      }
      const nonce = crypto.randomBytes(6).toString("hex");
      const tempDest = path.join(
        path.dirname(finalBinaryPath),
        `.${path.basename(finalBinaryPath)}.tmp-${process.pid}-${nonce}`,
      );
      try {
        fs.copyFileSync(stagedBinaryPath, tempDest);
        fs.chmodSync(tempDest, 0o755);
        fs.renameSync(tempDest, finalBinaryPath);
      } catch (copyError) {
        fs.rmSync(tempDest, { force: true });
        throw copyError;
      }
    }
    return finalBinaryPath;
  } catch (error) {
    if (createdOutDir) {
      fs.rmSync(createdOutDir, { recursive: true, force: true });
    }
    throw error;
  }
}

function _arraysEqual(left, right) {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((item, index) => item === right[index]);
}

/**
 * Computes the deterministic SHA-256 digest of a replacement GEOS static
 * archive or directory containing `libgeos_c.a` and `libgeos.a`.
 *
 * Use to compare expected replacement archive inputs against the digest
 * returned by `linkedGeos` after relinking a desktop binary.
 */
export function getGeosDigestFromPath(geosLibrary) {
  const located = _locateGeosArchives(geosLibrary);
  return _computeArchivesDigest(located.selectedPaths);
}

/**
 * Extracts the normalized component and version inventory from a native DuckDB
 * kit manifest, omitting filesystem paths, artifact digests, and signed bytes.
 *
 * Use when recording or comparing clean builds across independent build hosts
 * or cache directories.
 */
export function getComponentInventoryFromKit(kit) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest object is required");
  }

  const staticArchives = [
    ...(kit.library ? [path.basename(kit.library)] : []),
    ...(Array.isArray(kit.linkFlags)
      ? kit.linkFlags
          .filter((flag) => typeof flag === "string" && flag.endsWith(".a"))
          .map((flag) => path.basename(flag))
      : []),
  ].sort();

  const components = Array.isArray(kit.licenses)
    ? kit.licenses
        .map((entry) => ({
          name: entry.name,
          version: entry.version,
          license: entry.license,
        }))
        .sort((left, right) => left.name.localeCompare(right.name))
    : [];

  return {
    version: kit.version ?? "",
    target: kit.target ?? "",
    deploymentTarget: kit.sdk?.deploymentTarget ?? "",
    extensions: Array.isArray(kit.extensions) ? [...kit.extensions].sort() : [],
    staticArchives,
    components,
  };
}

/**
 * Inspects every static archive on disk referenced by a native DuckDB kit and
 * returns its sorted `ar -t` object member list, embedded library version
 * string (where defined), and linked extension loader classes.
 */
export function getArtifactInventoryFromKit(kit) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest object is required");
  }

  const archivePaths = [
    ...(kit.library ? [kit.library] : []),
    ...(Array.isArray(kit.linkFlags)
      ? kit.linkFlags.filter(
          (flag) => typeof flag === "string" && flag.endsWith(".a"),
        )
      : []),
  ].sort((left, right) =>
    path.basename(left).localeCompare(path.basename(right)),
  );

  return archivePaths.map((archivePath) => {
    if (!fs.existsSync(archivePath)) {
      throw new Error(
        `Static archive missing on disk for artifact inventory: ${path.basename(archivePath)}`,
      );
    }
    const name = path.basename(archivePath);
    const members = _listArchiveMembers(archivePath);
    const version = _extractEmbeddedVersionFromArchive(name, archivePath);
    const extensionClasses =
      name === "libduckdb_generated_extension_loader.a"
        ? _extractExtensionClassesFromArchive(archivePath)
        : undefined;

    return {
      name,
      version,
      members,
      ...(extensionClasses ? { extensionClasses } : {}),
    };
  });
}

/**
 * Compares two clean native DuckDB kit builds by manifest metadata, actual
 * on-disk `ar -t` archive member lists, embedded library version strings,
 * extension loader classes, and GEOS CAPI alignment rather than signed bytes.
 */
export function compareCleanBuilds(kitA, kitB, options = {}) {
  const { probeA, probeB } = options;
  const left = getComponentInventoryFromKit(kitA);
  const right = getComponentInventoryFromKit(kitB);
  const artifactsLeft = getArtifactInventoryFromKit(kitA);
  const artifactsRight = getArtifactInventoryFromKit(kitB);
  const differences = [];

  if (left.version !== right.version) {
    differences.push(
      `DuckDB version differs: '${left.version}' vs '${right.version}'`,
    );
  }
  if (left.target !== right.target) {
    differences.push(
      `Target triple differs: '${left.target}' vs '${right.target}'`,
    );
  }
  if (left.deploymentTarget !== right.deploymentTarget) {
    differences.push(
      `Deployment target differs: '${left.deploymentTarget}' vs '${right.deploymentTarget}'`,
    );
  }

  if (!_arraysEqual(left.extensions, right.extensions)) {
    differences.push(
      `Extensions differ: [${left.extensions.join(", ")}] vs [${right.extensions.join(", ")}]`,
    );
  }

  const leftArchives = new Set(left.staticArchives);
  const rightArchives = new Set(right.staticArchives);
  left.staticArchives
    .filter((name) => !rightArchives.has(name))
    .forEach((name) => {
      differences.push(`Static archive missing from second build: ${name}`);
    });
  right.staticArchives
    .filter((name) => !leftArchives.has(name))
    .forEach((name) => {
      differences.push(`Unexpected static archive in second build: ${name}`);
    });

  const leftByName = new Map(
    left.components.map((entry) => [entry.name, entry]),
  );
  const rightByName = new Map(
    right.components.map((entry) => [entry.name, entry]),
  );
  const allComponentNames = [
    ...new Set([...leftByName.keys(), ...rightByName.keys()]),
  ].sort();

  allComponentNames.forEach((name) => {
    const leftEntry = leftByName.get(name);
    const rightEntry = rightByName.get(name);
    if (!leftEntry) {
      differences.push(
        `Extra component in second build: ${name} (${rightEntry.version}, ${rightEntry.license})`,
      );
      return;
    }
    if (!rightEntry) {
      differences.push(
        `Missing component in second build: ${name} (${leftEntry.version}, ${leftEntry.license})`,
      );
      return;
    }
    if (leftEntry.version !== rightEntry.version) {
      differences.push(
        `Component '${name}' version differs: '${leftEntry.version}' vs '${rightEntry.version}'`,
      );
    }
    if (leftEntry.license !== rightEntry.license) {
      differences.push(
        `Component '${name}' license differs: '${leftEntry.license}' vs '${rightEntry.license}'`,
      );
    }
  });

  // Cross-check each kit's declared GEOS version against libgeos_c.a so stale
  // labels fail even when both builds carry the same stale manifest string.
  [
    ["first", left, artifactsLeft],
    ["second", right, artifactsRight],
  ].forEach(([label, manifestInv, artifactInv]) => {
    const declaredGeos = manifestInv.components.find(
      (entry) => entry.name === "geos",
    );
    const geosArtifact = artifactInv.find(
      (entry) => entry.name === "libgeos_c.a",
    );
    if (!declaredGeos) {
      differences.push(
        `Manifest for ${label} build is missing geos component entry`,
      );
      return;
    }
    if (!geosArtifact?.version) {
      differences.push(
        `Artifact libgeos_c.a in ${label} build is missing embedded GEOS CAPI version`,
      );
      return;
    }
    if (!geosArtifact.version.startsWith(`${declaredGeos.version}-CAPI-`)) {
      differences.push(
        `GEOS version mismatch in ${label} build: manifest declares '${declaredGeos.version}' but libgeos_c.a embeds '${geosArtifact.version}'`,
      );
    }
  });

  const leftArtifactsByName = new Map(
    artifactsLeft.map((entry) => [entry.name, entry]),
  );
  const rightArtifactsByName = new Map(
    artifactsRight.map((entry) => [entry.name, entry]),
  );
  const allArtifactNames = [
    ...new Set([...leftArtifactsByName.keys(), ...rightArtifactsByName.keys()]),
  ].sort();

  allArtifactNames.forEach((archiveName) => {
    const leftEntry = leftArtifactsByName.get(archiveName);
    const rightEntry = rightArtifactsByName.get(archiveName);
    if (!leftEntry || !rightEntry) {
      return;
    }
    if (leftEntry.version !== rightEntry.version) {
      differences.push(
        `Embedded version in ${archiveName} differs: '${leftEntry.version}' vs '${rightEntry.version}'`,
      );
    }
    if (!_arraysEqual(leftEntry.members, rightEntry.members)) {
      const leftSet = new Set(leftEntry.members);
      const rightSet = new Set(rightEntry.members);
      const missingInSecond = leftEntry.members.filter(
        (member) => !rightSet.has(member),
      );
      const extraInSecond = rightEntry.members.filter(
        (member) => !leftSet.has(member),
      );
      differences.push(
        `Archive ${archiveName} object members differ (count ${leftEntry.members.length} vs ${rightEntry.members.length}; missing=[${missingInSecond.slice(0, 5).join(", ")}], extra=[${extraInSecond.slice(0, 5).join(", ")}])`,
      );
    }
    if (leftEntry.extensionClasses || rightEntry.extensionClasses) {
      const leftClasses = leftEntry.extensionClasses ?? [];
      const rightClasses = rightEntry.extensionClasses ?? [];
      if (!_arraysEqual(leftClasses, rightClasses)) {
        differences.push(
          `Archive ${archiveName} extension loader classes differ: [${leftClasses.join(", ")}] vs [${rightClasses.join(", ")}]`,
        );
      }
    }
  });

  if (probeA && probeB) {
    if (probeA.duckdbVersion !== probeB.duckdbVersion) {
      differences.push(
        `Probe DuckDB version differs: '${probeA.duckdbVersion}' vs '${probeB.duckdbVersion}'`,
      );
    }
    if (probeA.projData?.projVersion !== probeB.projData?.projVersion) {
      differences.push(
        `Probe PROJ version differs: '${probeA.projData?.projVersion ?? ""}' vs '${probeB.projData?.projVersion ?? ""}'`,
      );
    }
  }

  return {
    matches: differences.length === 0,
    differences,
    left,
    right,
    artifactsLeft,
    artifactsRight,
  };
}

/**
 * Inspects a signed Mach-O binary produced by `relink` and returns its
 * verified GEOS linkage provenance directly from the binary image.
 *
 * Verifies the strict code signature, static GEOS symbols, absence of dynamic
 * GEOS libraries, embedded `__TEXT,__geos_prov` metadata, and matching
 * `GEOS_CAPI_VERSION` string inside `__TEXT,__cstring`.
 */
export async function getLinkedGeosFromBinary(binaryPath) {
  if (typeof binaryPath !== "string" || binaryPath.trim().length === 0) {
    throw new Error("binaryPath must be a non-empty string");
  }
  const resolvedBinary = path.resolve(binaryPath);
  if (!fs.existsSync(resolvedBinary)) {
    throw new Error(`Binary not found: ${resolvedBinary}`);
  }

  try {
    execFileSync("codesign", ["--verify", "--strict", resolvedBinary], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    throw new Error(
      `Binary failed strict codesign verification: ${error.stderr?.toString() || error.message}`,
    );
  }

  const archs = inspectMachOArchs(resolvedBinary);
  if (archs.length !== 1) {
    throw new Error(
      `Expected single-architecture Mach-O binary, got: ${archs.join(" ")}`,
    );
  }
  const actualArch = archs[0];

  const nonSystemDylibs = inspectLinkedDylibs(resolvedBinary).filter(
    (dylib) =>
      !dylib.startsWith("/usr/lib/") &&
      !dylib.startsWith("/System/Library/Frameworks/"),
  );
  if (nonSystemDylibs.length > 0) {
    throw new Error(
      `Relinked binary unexpectedly links non-system dylib(s): ${nonSystemDylibs.join(", ")}`,
    );
  }

  const definedSymbols = new Set(inspectDefinedSymbols(resolvedBinary));
  const missingSymbols = REQUIRED_LINKED_GEOS_SYMBOLS.filter(
    (symbol) => !definedSymbols.has(symbol),
  );
  if (missingSymbols.length > 0) {
    throw new Error(
      `Binary is missing statically linked GEOS symbol(s): ${missingSymbols.join(", ")}`,
    );
  }

  const provenanceBuffer = _readMachOSection(
    resolvedBinary,
    PROVENANCE_SEGMENT,
    PROVENANCE_SECTION,
  );
  if (!provenanceBuffer) {
    throw new Error(
      `Binary is missing embedded Mach-O provenance section ${PROVENANCE_SEGMENT},${PROVENANCE_SECTION}: ${resolvedBinary}`,
    );
  }

  let provenance;
  try {
    provenance = JSON.parse(provenanceBuffer.toString("utf8"));
  } catch (error) {
    throw new Error(
      `Corrupt ${PROVENANCE_SEGMENT},${PROVENANCE_SECTION} JSON provenance: ${error.message}`,
    );
  }

  if (
    provenance.schemaVersion !== PROVENANCE_SCHEMA_VERSION ||
    typeof provenance.geosDigest !== "string" ||
    !/^[0-9a-f]{64}$/.test(provenance.geosDigest) ||
    typeof provenance.geosVersion !== "string" ||
    provenance.geosVersion.length === 0 ||
    !Array.isArray(provenance.archives) ||
    provenance.archives.length === 0
  ) {
    throw new Error(
      `Invalid GEOS provenance payload embedded in ${resolvedBinary}`,
    );
  }

  if (provenance.arch !== actualArch) {
    throw new Error(
      `Provenance architecture '${provenance.arch}' does not match binary architecture '${actualArch}'`,
    );
  }

  const cstringBuffer = _readMachOSection(
    resolvedBinary,
    "__TEXT",
    "__cstring",
  );
  if (!cstringBuffer) {
    throw new Error(
      `Binary is missing __TEXT,__cstring section: ${resolvedBinary}`,
    );
  }

  const binaryGeosVersions = [
    ...new Set(
      cstringBuffer
        .toString("latin1")
        .split("\0")
        .filter((entry) => GEOS_CAPI_VERSION_EXACT.test(entry)),
    ),
  ];

  if (!binaryGeosVersions.includes(provenance.geosVersion)) {
    throw new Error(
      `Embedded GEOS version '${provenance.geosVersion}' was not found in binary __TEXT,__cstring (found: ${binaryGeosVersions.join(", ") || "none"})`,
    );
  }
  if (binaryGeosVersions.length > 1) {
    throw new Error(
      `Conflicting GEOS CAPI version strings linked in binary: ${binaryGeosVersions.join(", ")}`,
    );
  }

  return provenance;
}

/**
 * Returns the verified SHA-256 GEOS digest embedded in and cross-checked
 * against a relinked, code-signed Mach-O probe binary.
 *
 * Use in LGPL relinking tests and release checks to confirm which GEOS static
 * archive was actually linked into the executable without sidecar files.
 */
export async function linkedGeos(binaryPath) {
  const provenance = await getLinkedGeosFromBinary(binaryPath);
  return provenance.geosDigest;
}

/**
 * Rebuilds only GEOS from the pinned source archive into static `libgeos.a`
 * and `libgeos_c.a` archives without recompiling DuckDB, GDAL, or PROJ.
 *
 * Rejects occupied destination paths without modifying them, stages inside a
 * private sibling directory using the canonical recipe flags and sanitized
 * build environment, validates the archives before publishing, and publishes
 * atomically into `outputDir`.
 */
export async function buildGeosFromSource(options) {
  const {
    target,
    cacheDir = DEFAULT_CACHE_DIR,
    outputDir,
    patchWord,
    sourceArchivePath,
    inputsPath = DEFAULT_INPUTS_PATH,
    inputsOverride,
    commandRunner = runCommand,
    toolchainOverride,
    ninjaPathOverride,
  } = options ?? {};

  const targetConfig = getTargetConfigFromTarget(target);
  if (!outputDir) {
    throw new Error("outputDir is required to build GEOS from source");
  }

  const resolvedOut = path.resolve(outputDir);
  if (fs.existsSync(resolvedOut)) {
    const stat = fs.statSync(resolvedOut);
    if (!stat.isDirectory()) {
      throw new Error(
        `outputDir must be empty or absent (existing non-directory): ${resolvedOut}`,
      );
    }
    if (fs.readdirSync(resolvedOut).length > 0) {
      throw new Error(`outputDir must be empty or absent: ${resolvedOut}`);
    }
  }

  const inputs =
    inputsOverride ?? JSON.parse(fs.readFileSync(inputsPath, "utf8"));
  const geosSource = inputs.sources.find((entry) => entry.name === "geos");
  if (!geosSource) {
    throw new Error(`GEOS source entry missing from ${inputsPath}`);
  }

  const archivePath = path.resolve(
    sourceArchivePath ?? path.join(cacheDir, "sources", geosSource.filename),
  );
  if (!fs.existsSync(archivePath)) {
    throw new Error(`Pinned GEOS source archive not found: ${archivePath}`);
  }

  const actualSha256 = sha256File(archivePath);
  if (actualSha256 !== geosSource.sha256) {
    throw new Error(
      `GEOS source archive SHA-256 mismatch: expected ${geosSource.sha256}, got ${actualSha256}`,
    );
  }
  if (geosSource.sha512) {
    const actualSha512 = sha512File(archivePath);
    if (actualSha512 !== geosSource.sha512) {
      throw new Error(
        `GEOS source archive SHA-512 mismatch: expected ${geosSource.sha512}, got ${actualSha512}`,
      );
    }
  }

  const start = performance.now();
  const deploymentTarget = inputs.deploymentTarget ?? "15.0";
  const toolchain = toolchainOverride ?? detectToolchain(deploymentTarget);
  const ninjaPath =
    ninjaPathOverride ??
    execFileSync("which", ["ninja"], { encoding: "utf8" }).trim();
  const jobs = Math.max(1, os.cpus().length);

  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  const scratchDir = fs.mkdtempSync(
    path.join(path.dirname(resolvedOut), ".geos-build-"),
  );
  const extractDir = path.join(scratchDir, "src");
  const buildDir = path.join(scratchDir, "build");
  const stagedInstallDir = path.join(scratchDir, "install");
  fs.mkdirSync(extractDir, { recursive: true });
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(stagedInstallDir, { recursive: true });

  try {
    await commandRunner("tar", ["-xzf", archivePath, "-C", extractDir], {
      logPrefix: "tar geos",
    });

    const extractedEntries = fs
      .readdirSync(extractDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory());
    const sourceDir =
      extractedEntries.length === 1
        ? path.join(extractDir, extractedEntries[0].name)
        : extractDir;

    if (typeof patchWord === "string" && patchWord.length > 0) {
      const versionTxtPath = path.join(sourceDir, "Version.txt");
      const versionTxt = fs.readFileSync(versionTxtPath, "utf8");
      const updatedVersionTxt = versionTxt.replace(
        /^GEOS_PATCH_WORD=.*$/m,
        `GEOS_PATCH_WORD=${patchWord}`,
      );
      if (updatedVersionTxt === versionTxt) {
        throw new Error(
          `Unable to update GEOS_PATCH_WORD in ${versionTxtPath}`,
        );
      }
      fs.writeFileSync(versionTxtPath, updatedVersionTxt, "utf8");
    }

    const env = makeBuildEnvFromHost(stagedInstallDir, deploymentTarget);
    const prefixMapCmakePath = writePrefixMapCmakeFile(scratchDir);
    const cmakeArgs = makeGeosCmakeArgs({
      sourceDir,
      buildDir,
      targetConfig,
      toolchain,
      installPrefix: stagedInstallDir,
      ninjaPath,
      workDir: scratchDir,
      prefixMapCmakePath,
    });

    await commandRunner("cmake", cmakeArgs, {
      env,
      logPrefix: "cmake configure geos",
    });
    await commandRunner(
      "cmake",
      ["--build", buildDir, "--parallel", String(jobs)],
      { env, logPrefix: "cmake build geos" },
    );
    await commandRunner("cmake", ["--install", buildDir], {
      env,
      logPrefix: "cmake install geos",
    });

    const stagedLibDir = path.join(stagedInstallDir, "lib");
    const stagedGeosCPath = path.join(stagedLibDir, "libgeos_c.a");
    const stagedGeosCppPath = path.join(stagedLibDir, "libgeos.a");
    if (!fs.existsSync(stagedGeosCPath) || !fs.existsSync(stagedGeosCppPath)) {
      throw new Error(
        `GEOS build did not produce expected static archives in ${stagedLibDir}`,
      );
    }

    _assertValidGeosArchivePair({
      effectiveGeosCPath: stagedGeosCPath,
      effectiveGeosCppPath: stagedGeosCppPath,
      expectedArch: targetConfig.lipoArch,
      target,
    });

    const geosDigest = getGeosDigestFromPath(stagedLibDir);
    const geosVersion = extractGeosCapiVersionFromArchive(stagedGeosCPath);

    if (fs.existsSync(resolvedOut)) {
      if (fs.readdirSync(resolvedOut).length > 0) {
        throw new Error(
          `outputDir became non-empty before publish: ${resolvedOut}`,
        );
      }
      fs.rmdirSync(resolvedOut);
    }
    fs.renameSync(stagedInstallDir, resolvedOut);

    const libDir = path.join(resolvedOut, "lib");
    return {
      installDir: resolvedOut,
      libDir,
      geosCPath: path.join(libDir, "libgeos_c.a"),
      geosCppPath: path.join(libDir, "libgeos.a"),
      geosDigest,
      geosVersion,
      buildMs: Math.round((performance.now() - start) * 1000) / 1000,
    };
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
}

/**
 * Relinks the standalone DuckDB spatial probe against a replacement GEOS
 * static library without rebuilding DuckDB, GDAL, or PROJ, signs the rebuilt
 * binary with hardened runtime, verifies link-map provenance and offline
 * execution against the validated base kit, and returns the signed binary path.
 */
export async function relink(kit, geosLibrary, options = {}) {
  const {
    outputPath,
    probeSourcePath = DEFAULT_PROBE_SOURCE_PATH,
    referencePath = DEFAULT_REFERENCE_PATH,
    verifyOffline = true,
    entitlementsPath,
    validateOptions,
  } = options ?? {};

  validateKit(kit, validateOptions);

  const targetConfig = getTargetConfigFromTarget(kit.target);
  const expectedArch = targetConfig.lipoArch;

  const locatedGeos = _locateGeosArchives(geosLibrary);
  const {
    relinkKit,
    originalGeosC,
    originalGeosCpp,
    effectiveGeosCPath,
    effectiveGeosCppPath,
  } = _buildRelinkedKit(kit, locatedGeos);

  _assertValidGeosArchivePair({
    effectiveGeosCPath,
    effectiveGeosCppPath,
    expectedArch,
    target: kit.target,
  });

  const geosDigest = _computeArchivesDigest(locatedGeos.selectedPaths);
  const geosVersion = extractGeosCapiVersionFromArchive(effectiveGeosCPath);

  const effectiveArchiveList =
    effectiveGeosCppPath === effectiveGeosCPath
      ? [{ path: effectiveGeosCPath, replaced: true }]
      : [
          {
            path: effectiveGeosCppPath,
            replaced: locatedGeos.geosCppPath !== undefined,
          },
          {
            path: effectiveGeosCPath,
            replaced: locatedGeos.geosCPath !== undefined,
          },
        ];

  const provenance = {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    target: kit.target,
    arch: expectedArch,
    geosDigest,
    geosVersion,
    archives: effectiveArchiveList.map((entry) => ({
      name: path.basename(entry.path),
      sha256: sha256File(entry.path),
      bytes: fs.statSync(entry.path).size,
      replaced: entry.replaced,
    })),
    kitInputDigest: kit.inputDigest ?? "",
    extensions: [...kit.extensions].sort(),
  };

  const stagedName = outputPath
    ? path.basename(path.resolve(outputPath))
    : "probe";
  const scratchDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "duckdb-relink-work-"),
  );
  const stagedBinaryPath = path.join(scratchDir, stagedName);
  const provenancePath = path.join(scratchDir, "geos-provenance.json");
  const linkMapPath = path.join(scratchDir, "probe.map");

  try {
    fs.writeFileSync(provenancePath, `${JSON.stringify(provenance)}\n`, "utf8");

    await compileProbe(relinkKit, {
      probeSourcePath,
      outputPath: stagedBinaryPath,
      extraCompileFlags: [
        "-Wl,-u,_GEOSversion",
        `-Wl,-map,${linkMapPath}`,
        `-Wl,-sectcreate,${PROVENANCE_SEGMENT},${PROVENANCE_SECTION},${provenancePath}`,
      ],
    });

    const replacedArchives = locatedGeos.selectedPaths;
    const disallowedOriginals = [
      ...(locatedGeos.geosCPath &&
      fs.realpathSync(locatedGeos.geosCPath) !== fs.realpathSync(originalGeosC)
        ? [originalGeosC]
        : []),
      ...(locatedGeos.geosCppPath &&
      fs.realpathSync(locatedGeos.geosCppPath) !==
        fs.realpathSync(originalGeosCpp)
        ? [originalGeosCpp]
        : []),
    ];

    const mapText = fs.readFileSync(linkMapPath, "utf8");
    _verifyLinkMap(mapText, {
      replacedArchives,
      disallowedOriginals,
      effectiveGeosCPath,
    });

    const signInfo = await signAndInspectProbe(stagedBinaryPath, {
      entitlementsPath,
    });
    if (
      !signInfo.signed ||
      !signInfo.strictlyVerified ||
      !signInfo.hasHardenedRuntime ||
      signInfo.validationDisabled
    ) {
      throw new Error(
        `Relinked probe failed hardened runtime signing checks: ${signInfo.errors.join("; ")}`,
      );
    }

    const verifiedDigest = await linkedGeos(stagedBinaryPath);
    if (verifiedDigest !== geosDigest) {
      throw new Error(
        `Relinked probe provenance mismatch: expected ${geosDigest}, inspected ${verifiedDigest}`,
      );
    }

    if (verifyOffline) {
      const report = await runSignedProbeVerification({
        kit,
        binaryPath: stagedBinaryPath,
        referencePath,
        entitlementsPath,
      });
      if (!report.ok) {
        throw new Error(
          `Relinked probe failed offline verification (${report.failureCategory}): ${JSON.stringify(report.failures)}`,
        );
      }
      const expectedExtensions = [...kit.extensions].sort();
      const actualExtensions = [...report.linkedParts.extensions].sort();
      if (!_arraysEqual(expectedExtensions, actualExtensions)) {
        throw new Error(
          `Relinked probe extension inventory drifted: expected [${expectedExtensions.join(", ")}], got [${actualExtensions.join(", ")}]`,
        );
      }
    }

    return _publishBinaryAtomically(stagedBinaryPath, outputPath);
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
}

function _parseCliArgs(argv) {
  const parsed = {
    target: undefined,
    kitPath: undefined,
    geosPath: undefined,
    outPath: undefined,
    cacheDir: DEFAULT_CACHE_DIR,
    inspectPath: undefined,
    comparePaths: [],
    verifyOffline: true,
    help: false,
  };

  argv.reduce((pendingFlag, token) => {
    if (pendingFlag === "--target") {
      parsed.target = token;
      return undefined;
    }
    if (pendingFlag === "--kit") {
      parsed.kitPath = token;
      return undefined;
    }
    if (pendingFlag === "--geos") {
      parsed.geosPath = token;
      return undefined;
    }
    if (pendingFlag === "--out") {
      parsed.outPath = token;
      return undefined;
    }
    if (pendingFlag === "--cache-dir") {
      parsed.cacheDir = token;
      return undefined;
    }
    if (pendingFlag === "--inspect") {
      parsed.inspectPath = token;
      return undefined;
    }
    if (pendingFlag === "--compare-1") {
      parsed.comparePaths.push(token);
      return "--compare-2";
    }
    if (pendingFlag === "--compare-2") {
      parsed.comparePaths.push(token);
      return undefined;
    }
    if (
      token === "--target" ||
      token === "--kit" ||
      token === "--geos" ||
      token === "--out" ||
      token === "--cache-dir" ||
      token === "--inspect"
    ) {
      return token;
    }
    if (token.startsWith("--target=")) {
      parsed.target = token.slice("--target=".length);
      return undefined;
    }
    if (token.startsWith("--kit=")) {
      parsed.kitPath = token.slice("--kit=".length);
      return undefined;
    }
    if (token.startsWith("--geos=")) {
      parsed.geosPath = token.slice("--geos=".length);
      return undefined;
    }
    if (token.startsWith("--out=")) {
      parsed.outPath = token.slice("--out=".length);
      return undefined;
    }
    if (token.startsWith("--cache-dir=")) {
      parsed.cacheDir = token.slice("--cache-dir=".length);
      return undefined;
    }
    if (token.startsWith("--inspect=")) {
      parsed.inspectPath = token.slice("--inspect=".length);
      return undefined;
    }
    if (token === "--compare") {
      return "--compare-1";
    }
    if (token === "--no-verify") {
      parsed.verifyOffline = false;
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
    "Usage:",
    "  node apps/desktop/native/duckdb/relink.mjs --target <triple> --geos <lib-or-dir> [--out <probe>] [--cache-dir <dir>] [--no-verify]",
    "  node apps/desktop/native/duckdb/relink.mjs --kit <kit.json> [--target <triple>] --geos <lib-or-dir> [--out <probe>] [--no-verify]",
    "  node apps/desktop/native/duckdb/relink.mjs --inspect <relinked-probe>",
    "  node apps/desktop/native/duckdb/relink.mjs --compare <kit-a.json> <kit-b.json>",
    "",
    `Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    "",
  ].join("\n");
}

/**
 * Runs the `relink.mjs` command-line workflow for inspecting, comparing, or
 * relinking a DuckDB kit, writing sanitized JSON output to stdout.
 */
export async function runRelinkCli(argv, options = {}) {
  const {
    loadKitFn = loadAndValidateKitFromPath,
    buildKitFn = buildKit,
    relinkFn = relink,
    inspectFn = getLinkedGeosFromBinary,
    writeStdout = (chunk) => {
      process.stdout.write(chunk);
    },
    writeStderr = (chunk) => {
      process.stderr.write(chunk);
    },
  } = options;

  const args = _parseCliArgs(argv);
  if (args.help) {
    writeStdout(_formatUsage());
    return;
  }

  if (args.inspectPath) {
    const info = await inspectFn(args.inspectPath);
    writeStdout(`${JSON.stringify(info, null, 2)}\n`);
    return;
  }

  if (args.comparePaths.length === 2) {
    const kitA = loadKitFn(args.comparePaths[0]);
    const kitB = loadKitFn(args.comparePaths[1]);
    const comparison = compareCleanBuilds(kitA, kitB);
    writeStdout(`${JSON.stringify(comparison, null, 2)}\n`);
    if (!comparison.matches) {
      process.exitCode = 1;
    }
    return;
  }

  if ((!args.target && !args.kitPath) || !args.geosPath) {
    writeStderr(_formatUsage());
    process.exitCode = 1;
    return;
  }

  const kit = args.kitPath
    ? loadKitFn(args.kitPath, {
        expectedTarget: args.target,
      })
    : await buildKitFn({
        target: args.target,
        cacheDir: args.cacheDir,
        offline: true,
      });

  const rebuiltPath = await relinkFn(kit, args.geosPath, {
    outputPath: args.outPath,
    verifyOffline: args.verifyOffline,
  });
  const provenance = await inspectFn(rebuiltPath);

  const safeOutput = makeSafeDiagnosticValue(
    {
      ok: true,
      outputName: path.basename(rebuiltPath),
      outputSpecified: Boolean(args.outPath),
      provenance,
    },
    [
      ...getCliPathsFromArgv(argv),
      rebuiltPath,
      path.dirname(path.resolve(rebuiltPath)),
    ],
  );
  writeStdout(`${JSON.stringify(safeOutput, null, 2)}\n`);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const cliArgv = process.argv.slice(2);
  runRelinkCli(cliArgv).catch((error) => {
    const message = sanitizeDiagnosticText(
      error?.message ?? String(error),
      getCliPathsFromArgv(cliArgv),
    );
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}

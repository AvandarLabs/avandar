/**
 * Mach-O provenance section inspection, linker-map verification, and
 * allowlisted diagnostic serialization for relinked probe binaries.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { makeSafeDiagnosticValue } from "../probeRunnerHelpers.mjs";
import {
  GEOS_CAPI_VERSION_EXACT,
  inspectDefinedSymbols,
  inspectLinkedDylibs,
  inspectMachOArchs,
} from "../toolchainHelpers.mjs";

/** Mach-O segment carrying embedded GEOS relink provenance JSON. */
export const PROVENANCE_SEGMENT = "__TEXT";

/** Mach-O section carrying embedded GEOS relink provenance JSON. */
export const PROVENANCE_SECTION = "__geos_prov";

/** Current schema version for embedded GEOS relink provenance JSON. */
export const PROVENANCE_SCHEMA_VERSION = 1;

const REQUIRED_LINKED_GEOS_SYMBOLS = [
  "_GEOSversion",
  "_GEOS_init_r",
  "_GEOSBuffer_r",
  "_GEOSIntersects_r",
];

function _readMachOSection(binaryPath, segmentName, sectionName) {
  const otoolLoad = execFileSync("otool", ["-l", binaryPath], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  const matchedBlock = otoolLoad
    .split(/\nSection\n/)
    .slice(1)
    .find((block) => {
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
  const fileDescriptor = fs.openSync(binaryPath, "r");
  try {
    const bytesRead = fs.readSync(fileDescriptor, buffer, 0, size, offset);
    if (bytesRead !== size) {
      throw new Error(
        `Truncated Mach-O section ${segmentName},${sectionName}: expected ${size} bytes, read ${bytesRead}`,
      );
    }
  } finally {
    fs.closeSync(fileDescriptor);
  }
  return buffer;
}

function _parseLinkMapObjectFiles(objectLines) {
  const archiveByFileIndex = new Map();
  const memberCountByRealPath = new Map();

  objectLines.forEach((line) => {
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

  return { archiveByFileIndex, memberCountByRealPath };
}

/**
 * Verifies a linker `-Wl,-map` file to prove replacement GEOS archives were
 * linked, replaced originals were excluded, and `_GEOSversion` resolved from
 * `effectiveGeosCPath`. Called by `relink`.
 */
export function verifyLinkMap(mapText, options) {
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
  const { archiveByFileIndex, memberCountByRealPath } =
    _parseLinkMapObjectFiles(lines.slice(objectFilesStart + 1, objectFilesEnd));

  replacedArchives.forEach((archivePath) => {
    const linkedMembers =
      memberCountByRealPath.get(fs.realpathSync(archivePath)) ?? 0;
    if (linkedMembers === 0) {
      throw new Error(
        `Linker map shows zero object members linked from replacement GEOS archive: ${archivePath}`,
      );
    }
  });

  disallowedOriginals.forEach((originalPath) => {
    const leakedMembers =
      memberCountByRealPath.get(fs.realpathSync(originalPath)) ?? 0;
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

  const actualGeosCRealPath = archiveByFileIndex.get(
    Number.parseInt(symbolMatch[1], 10),
  );
  const expectedGeosCRealPath = fs.realpathSync(effectiveGeosCPath);
  if (actualGeosCRealPath !== expectedGeosCRealPath) {
    throw new Error(
      `Symbol _GEOSversion was linked from '${actualGeosCRealPath ?? "unknown"}' instead of '${expectedGeosCRealPath}'`,
    );
  }
}

function _assertBinaryImageIntegrity(resolvedBinary) {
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
  return archs[0];
}

function _readAndValidateEmbeddedProvenance(resolvedBinary, actualArch) {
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
  return provenance;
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

  const actualArch = _assertBinaryImageIntegrity(resolvedBinary);
  const provenance = _readAndValidateEmbeddedProvenance(
    resolvedBinary,
    actualArch,
  );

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
 * Filters a relink provenance object to its allowlisted public fields and
 * redacts host paths for safe CLI JSON output. Called by `runRelinkCli`.
 */
export function makeSafeRelinkProvenance(provenance, absoluteRedactedPaths) {
  if (!provenance || typeof provenance !== "object") {
    return makeSafeDiagnosticValue(provenance, absoluteRedactedPaths);
  }

  const allowlistedKeys = [
    "schemaVersion",
    "target",
    "arch",
    "geosDigest",
    "geosVersion",
    "kitInputDigest",
    "extensions",
  ];
  const allowlisted = {
    ...Object.fromEntries(
      allowlistedKeys
        .filter((key) => provenance[key] !== undefined)
        .map((key) => [key, provenance[key]]),
    ),
    ...(Array.isArray(provenance.archives)
      ? {
          archives: provenance.archives.map((entry) => ({
            name: entry.name,
            sha256: entry.sha256,
            bytes: entry.bytes,
            replaced: entry.replaced,
          })),
        }
      : {}),
  };

  return makeSafeDiagnosticValue(allowlisted, absoluteRedactedPaths);
}

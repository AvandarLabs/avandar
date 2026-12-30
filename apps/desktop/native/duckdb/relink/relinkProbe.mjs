/**
 * Relinks the standalone DuckDB spatial probe against a replacement GEOS
 * static archive, verifies linker-map and Mach-O provenance, signs with
 * hardened runtime, and optionally runs offline verification.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateKit } from "../build.mjs";
import {
  compileProbe,
  DEFAULT_PROBE_SOURCE_PATH,
  signAndInspectProbe,
} from "../probeRunnerHelpers.mjs";
import {
  arraysEqual,
  extractGeosCapiVersionFromArchive,
  getTargetConfigFromTarget,
  sha256File,
} from "../toolchainHelpers.mjs";
import {
  DEFAULT_REFERENCE_PATH,
  runSignedProbeVerification,
} from "../verify.mjs";
import {
  linkedGeos,
  PROVENANCE_SCHEMA_VERSION,
  PROVENANCE_SECTION,
  PROVENANCE_SEGMENT,
  verifyLinkMap,
} from "./binaryProvenance.mjs";
import {
  assertValidGeosArchivePair,
  computeArchivesDigest,
  locateGeosArchives,
} from "./geosArchives.mjs";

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
    relinkKit: { ...kit, linkFlags: updatedFlags },
    originalGeosC,
    originalGeosCpp,
    effectiveGeosCPath: locatedGeos.geosCPath ?? originalGeosC,
    effectiveGeosCppPath: locatedGeos.geosCppPath ?? originalGeosCpp,
  };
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

function _makeProvenancePayload(params) {
  const {
    kit,
    expectedArch,
    geosDigest,
    geosVersion,
    locatedGeos,
    effectiveGeosCPath,
    effectiveGeosCppPath,
  } = params;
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

  return {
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
}

async function _verifyRelinkedProbeOffline(params) {
  const { kit, stagedBinaryPath, referencePath, entitlementsPath } = params;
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
  if (!arraysEqual(expectedExtensions, actualExtensions)) {
    throw new Error(
      `Relinked probe extension inventory drifted: expected [${expectedExtensions.join(", ")}], got [${actualExtensions.join(", ")}]`,
    );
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
  const expectedArch = getTargetConfigFromTarget(kit.target).lipoArch;
  const locatedGeos = locateGeosArchives(geosLibrary);
  const {
    relinkKit,
    originalGeosC,
    originalGeosCpp,
    effectiveGeosCPath,
    effectiveGeosCppPath,
  } = _buildRelinkedKit(kit, locatedGeos);

  assertValidGeosArchivePair({
    effectiveGeosCPath,
    effectiveGeosCppPath,
    expectedArch,
    target: kit.target,
  });

  const geosDigest = computeArchivesDigest(locatedGeos.selectedPaths);
  const geosVersion = extractGeosCapiVersionFromArchive(effectiveGeosCPath);
  const provenance = _makeProvenancePayload({
    kit,
    expectedArch,
    geosDigest,
    geosVersion,
    locatedGeos,
    effectiveGeosCPath,
    effectiveGeosCppPath,
  });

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
    verifyLinkMap(fs.readFileSync(linkMapPath, "utf8"), {
      replacedArchives: locatedGeos.selectedPaths,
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
      await _verifyRelinkedProbeOffline({
        kit,
        stagedBinaryPath,
        referencePath,
        entitlementsPath,
      });
    }

    return _publishBinaryAtomically(stagedBinaryPath, outputPath);
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
}

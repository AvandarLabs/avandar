/**
 * Clean-build inventory extraction and cross-build comparison by manifest
 * components, on-disk archive members, and embedded library versions.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  arraysEqual,
  getExtensionClassesFromSymbols,
  inspectDefinedSymbols,
} from "../toolchainHelpers.mjs";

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
        ? getExtensionClassesFromSymbols(inspectDefinedSymbols(archivePath))
        : undefined;

    return {
      name,
      version,
      members,
      ...(extensionClasses ? { extensionClasses } : {}),
    };
  });
}

function _diffComponentEntries(leftComponents, rightComponents) {
  const leftByName = new Map(
    leftComponents.map((entry) => [entry.name, entry]),
  );
  const rightByName = new Map(
    rightComponents.map((entry) => [entry.name, entry]),
  );
  const allNames = [
    ...new Set([...leftByName.keys(), ...rightByName.keys()]),
  ].sort();

  return allNames.flatMap((name) => {
    const leftEntry = leftByName.get(name);
    const rightEntry = rightByName.get(name);
    if (!leftEntry) {
      return [
        `Extra component in second build: ${name} (${rightEntry.version}, ${rightEntry.license})`,
      ];
    }
    if (!rightEntry) {
      return [
        `Missing component in second build: ${name} (${leftEntry.version}, ${leftEntry.license})`,
      ];
    }
    return [
      leftEntry.version !== rightEntry.version
        ? `Component '${name}' version differs: '${leftEntry.version}' vs '${rightEntry.version}'`
        : undefined,
      leftEntry.license !== rightEntry.license
        ? `Component '${name}' license differs: '${leftEntry.license}' vs '${rightEntry.license}'`
        : undefined,
    ].filter(Boolean);
  });
}

function _diffGeosManifestToArtifact(label, manifestInv, artifactInv) {
  const declaredGeos = manifestInv.components.find(
    (entry) => entry.name === "geos",
  );
  const geosArtifact = artifactInv.find(
    (entry) => entry.name === "libgeos_c.a",
  );
  if (!declaredGeos) {
    return [`Manifest for ${label} build is missing geos component entry`];
  }
  if (!geosArtifact?.version) {
    return [
      `Artifact libgeos_c.a in ${label} build is missing embedded GEOS CAPI version`,
    ];
  }
  if (!geosArtifact.version.startsWith(`${declaredGeos.version}-CAPI-`)) {
    return [
      `GEOS version mismatch in ${label} build: manifest declares '${declaredGeos.version}' but libgeos_c.a embeds '${geosArtifact.version}'`,
    ];
  }
  return [];
}

function _diffArtifactInventories(artifactsLeft, artifactsRight) {
  const leftByName = new Map(artifactsLeft.map((entry) => [entry.name, entry]));
  const rightByName = new Map(
    artifactsRight.map((entry) => [entry.name, entry]),
  );
  const allNames = [
    ...new Set([...leftByName.keys(), ...rightByName.keys()]),
  ].sort();

  return allNames.flatMap((archiveName) => {
    const leftEntry = leftByName.get(archiveName);
    const rightEntry = rightByName.get(archiveName);
    if (!leftEntry || !rightEntry) {
      return [];
    }

    const leftSet = new Set(leftEntry.members);
    const rightSet = new Set(rightEntry.members);
    const missingInSecond = leftEntry.members.filter(
      (member) => !rightSet.has(member),
    );
    const extraInSecond = rightEntry.members.filter(
      (member) => !leftSet.has(member),
    );
    const leftClasses = leftEntry.extensionClasses ?? [];
    const rightClasses = rightEntry.extensionClasses ?? [];

    return [
      leftEntry.version !== rightEntry.version
        ? `Embedded version in ${archiveName} differs: '${leftEntry.version}' vs '${rightEntry.version}'`
        : undefined,
      !arraysEqual(leftEntry.members, rightEntry.members)
        ? `Archive ${archiveName} object members differ (count ${leftEntry.members.length} vs ${rightEntry.members.length}; missing=[${missingInSecond.slice(0, 5).join(", ")}], extra=[${extraInSecond.slice(0, 5).join(", ")}])`
        : undefined,
      (leftEntry.extensionClasses || rightEntry.extensionClasses) &&
      !arraysEqual(leftClasses, rightClasses)
        ? `Archive ${archiveName} extension loader classes differ: [${leftClasses.join(", ")}] vs [${rightClasses.join(", ")}]`
        : undefined,
    ].filter(Boolean);
  });
}

/**
 * Compares two clean native DuckDB kit builds by manifest metadata, actual
 * on-disk `ar -t` archive member lists, embedded library version strings,
 * extension loader classes, and GEOS CAPI alignment rather than signed bytes.
 */
export function compareCleanBuilds(kitA, kitB) {
  const left = getComponentInventoryFromKit(kitA);
  const right = getComponentInventoryFromKit(kitB);
  const artifactsLeft = getArtifactInventoryFromKit(kitA);
  const artifactsRight = getArtifactInventoryFromKit(kitB);

  const leftArchives = new Set(left.staticArchives);
  const rightArchives = new Set(right.staticArchives);

  const differences = [
    left.version !== right.version
      ? `DuckDB version differs: '${left.version}' vs '${right.version}'`
      : undefined,
    left.target !== right.target
      ? `Target triple differs: '${left.target}' vs '${right.target}'`
      : undefined,
    left.deploymentTarget !== right.deploymentTarget
      ? `Deployment target differs: '${left.deploymentTarget}' vs '${right.deploymentTarget}'`
      : undefined,
    !arraysEqual(left.extensions, right.extensions)
      ? `Extensions differ: [${left.extensions.join(", ")}] vs [${right.extensions.join(", ")}]`
      : undefined,
    ...left.staticArchives
      .filter((name) => !rightArchives.has(name))
      .map((name) => `Static archive missing from second build: ${name}`),
    ...right.staticArchives
      .filter((name) => !leftArchives.has(name))
      .map((name) => `Unexpected static archive in second build: ${name}`),
    ..._diffComponentEntries(left.components, right.components),
    // Cross-check each kit's declared GEOS version against libgeos_c.a so
    // stale labels fail even when both builds carry the same manifest string.
    ..._diffGeosManifestToArtifact("first", left, artifactsLeft),
    ..._diffGeosManifestToArtifact("second", right, artifactsRight),
    ..._diffArtifactInventories(artifactsLeft, artifactsRight),
  ].filter(Boolean);

  return {
    matches: differences.length === 0,
    differences,
    left,
    right,
    artifactsLeft,
    artifactsRight,
  };
}

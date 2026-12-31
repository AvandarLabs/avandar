/**
 * Behavioral tests for the native DuckDB and spatial kit builder and validator.
 *
 * Covers pinned archive digest enforcement, recipe and source metadata cache
 * invalidation, damaged cache rejection, extension and GDAL driver allowlists,
 * Mach-O target verification, ordered linkFlags, complete license inventories,
 * GEOS CAPI verification, build timing metadata, and concurrent build locking.
 */

import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildKit,
  DEFAULT_CACHE_DIR,
  loadAndValidateKitFromPath,
  validateKit,
} from "../build.mjs";
import {
  getExpectedLicenseEntriesFromInputs,
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
} from "../recipeHelpers.mjs";

/**
 * Absolute path of the native DuckDB recipe directory. Use it to locate recipe
 * files in tests, for example to copy them into a scratch directory.
 */
export const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
/**
 * Parsed contents of the checked-in `inputs.json`. Fixture kits use it by
 * default to derive the license inventory they must contain.
 */
export const DEFAULT_INPUTS = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "inputs.json"), "utf8"),
);

const CPU_TYPE_ARM64 = 0x0100000c;
const CPU_TYPE_X86_64 = 0x01000007;
const CPU_SUBTYPE_ARM64_ALL = 0;
const CPU_SUBTYPE_X86_64_ALL = 3;

/**
 * DuckDB extensions that every valid kit must include. Use it as the baseline
 * for extension allowlist checks, for example by adding an unexpected
 * extension.
 */
export const REQUIRED_EXTENSIONS = [
  "core_functions",
  "icu",
  "json",
  "parquet",
  "spatial",
];

/**
 * GEOS CAPI version string that kit validation accepts. Use it wherever a test
 * needs the version a genuine GEOS archive reports, for example in a fake GEOS
 * inspector.
 */
export const EXPECTED_GEOS_CAPI = "3.14.2dev-CAPI-1.20.5";

/**
 * Symbols that kit validation expects in each static archive, keyed by archive
 * file name. Use it as the baseline for symbol checks, for example by adding a
 * forbidden extension symbol.
 */
export const VALID_TEST_SYMBOLS = {
  "libduckdb_static.a": ["_duckdb_open", "_duckdb_query"],
  "libduckdb_generated_extension_loader.a": [
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_22CoreFunctionsExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_16ParquetExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_13JsonExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_12IcuExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_16SpatialExtensionEEEvv",
  ],
  "libspatial_extension.a": ["_spatial_duckdb_cpp_init"],
  "libgdal.a": ["_GDALAllRegister"],
  "libgeos_c.a": ["_GEOSversion", "_GEOSBuffer_r"],
};

/**
 * Fixed macOS toolchain description for `toolchainOverride`. Use it to keep
 * cache keys stable and independent of the host compiler, for example in cache
 * invalidation tests.
 */
export const FAKE_TOOLCHAIN = {
  compilerVersion: "Apple clang version 21.0.0 (test)",
  macosSdkVersion: "26.4",
  macosSdkPath: "/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk",
  ccPath: "/usr/bin/clang",
  cxxPath: "/usr/bin/clang++",
  deploymentTarget: "15.0",
};

function _sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function _sha512(content) {
  return crypto.createHash("sha512").update(content).digest("hex");
}

/**
 * Builds the bytes of a static archive whose only member is a Mach-O header for
 * `target`. Use it to give fixture archives a detectable architecture, for
 * example one that mismatches the kit target.
 */
export function makeMachOArchive(target) {
  const isArm64 = target === "aarch64-apple-darwin";
  const header = Buffer.alloc(32);
  header.writeUInt32LE(0xfeedfacf, 0);
  header.writeInt32LE(isArm64 ? CPU_TYPE_ARM64 : CPU_TYPE_X86_64, 4);
  header.writeInt32LE(
    isArm64 ? CPU_SUBTYPE_ARM64_ALL : CPU_SUBTYPE_X86_64_ALL,
    8,
  );
  header.writeUInt32LE(1, 12);

  const memberHeader = Buffer.from(
    `${"stub.o".padEnd(16, " ")}${"0".padEnd(12, " ")}${"0".padEnd(6, " ")}${"0".padEnd(6, " ")}${"100644".padEnd(8, " ")}${String(header.length).padEnd(10, " ")}\`\n`,
    "ascii",
  );
  const pad = header.length % 2 === 1 ? Buffer.from("\n") : Buffer.alloc(0);
  return Buffer.concat([
    Buffer.from("!<arch>\n", "ascii"),
    memberHeader,
    header,
    pad,
  ]);
}

function _walkFilesRelative(rootDir, currentDir = rootDir) {
  return fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        return _walkFilesRelative(rootDir, fullPath);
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

function _computeFixtureArtifactDigest(kitDir) {
  const hash = crypto.createHash("sha256");
  _walkFilesRelative(kitDir).forEach((relativePath) => {
    const fileBytes = fs.readFileSync(path.join(kitDir, relativePath));
    hash.update(
      `${relativePath}\0${fileBytes.length}\0${_sha256(fileBytes)}\n`,
    );
  });
  return hash.digest("hex");
}

/**
 * Writes a synthetic kit and its `kit.json` under `rootDir` and returns the kit
 * manifest. The kit is valid by default, and options can break individual
 * parts. Use it to test kit validation without compiling, for example with a
 * missing license notice.
 */
export function makeFixtureKitDirectory(options) {
  const {
    rootDir,
    target = "aarch64-apple-darwin",
    binaryTarget = target,
    extensions = REQUIRED_EXTENSIONS,
    inputDigest = "a".repeat(64),
    inputs = DEFAULT_INPUTS,
    omitGeosFromLinkFlags = false,
    extraArchives = [],
    omitArchiveNames = [],
    overrideLinkFlags,
    overrideIncludeDir,
    overrideProjData,
    overrideLicensePath,
    dropLicenseName,
    emptyLicenseName,
    overrideSdk,
  } = options;

  const includeDir = path.join(rootDir, "include");
  const libDir = path.join(rootDir, "lib");
  const projData = path.join(rootDir, "share", "proj");
  const licensesDir = path.join(rootDir, "licenses");

  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projData, { recursive: true });
  fs.mkdirSync(licensesDir, { recursive: true });

  fs.writeFileSync(
    path.join(includeDir, "duckdb.h"),
    "/* duckdb C header */\n",
  );
  fs.writeFileSync(
    path.join(includeDir, "duckdb.hpp"),
    "/* duckdb C++ header */\n",
  );
  fs.writeFileSync(path.join(projData, "proj.db"), "SQLite format 3\0");

  const archiveBytes = makeMachOArchive(binaryTarget);
  [...KIT_STATIC_ARCHIVES, ...extraArchives].forEach((archiveName) => {
    fs.writeFileSync(path.join(libDir, archiveName), archiveBytes);
  });

  const expectedLicenseEntries = getExpectedLicenseEntriesFromInputs(inputs);
  const licenses = expectedLicenseEntries
    .filter((entry) => entry.name !== dropLicenseName)
    .map((entry, index) => {
      const destPath = path.join(rootDir, entry.relativePath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const content =
        entry.name === emptyLicenseName
          ? ""
          : `${entry.name} ${entry.license} notice\n`;
      fs.writeFileSync(destPath, content, "utf8");
      return {
        name: entry.name,
        version: entry.version,
        license: entry.license,
        path:
          index === 0 && overrideLicensePath ? overrideLicensePath : destPath,
      };
    });

  const transitiveArchives = [
    ...KIT_STATIC_ARCHIVES.slice(1),
    ...extraArchives,
  ].filter((archiveName) => {
    if (omitGeosFromLinkFlags && archiveName.startsWith("libgeos")) {
      return false;
    }
    if (omitArchiveNames.includes(archiveName)) {
      return false;
    }
    return true;
  });

  const linkFlags =
    overrideLinkFlags ??
    (omitGeosFromLinkFlags ||
    extraArchives.length > 0 ||
    omitArchiveNames.length > 0
      ? [
          ...transitiveArchives.map((archiveName) =>
            path.join(libDir, archiveName),
          ),
          "-liconv",
          "-lc++",
        ]
      : makeExpectedLinkFlagsFromKitRoot(rootDir));

  const artifactDigest = _computeFixtureArtifactDigest(rootDir);
  const kit = {
    version: "1.5.5",
    target,
    inputDigest,
    artifactDigest,
    includeDir: overrideIncludeDir ?? includeDir,
    library: path.join(libDir, KIT_STATIC_ARCHIVES[0]),
    linkFlags,
    extensions,
    projData: overrideProjData ?? projData,
    licenses,
    sdk:
      overrideSdk === undefined
        ? {
            deploymentTarget: FAKE_TOOLCHAIN.deploymentTarget,
            macosSdkVersion: FAKE_TOOLCHAIN.macosSdkVersion,
            compilerVersion: FAKE_TOOLCHAIN.compilerVersion,
          }
        : overrideSdk,
  };

  fs.writeFileSync(
    path.join(rootDir, "kit.json"),
    `${JSON.stringify(kit, null, 2)}\n`,
  );
  return kit;
}

/**
 * Creates a unique temporary directory and returns its path. Use it to isolate
 * the files of one test, for example a scratch cache directory.
 */
export function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/**
 * Writes fake source archives into the `sources` directory of `cacheDir` and
 * returns matching build inputs. Use it to run `buildKit` offline without
 * downloading real sources, for example in cache reuse tests.
 */
export function makeTestInputs(cacheDir, payloadByName, extraFields = {}) {
  const sourcesDir = path.join(cacheDir, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const sources = Object.entries(payloadByName).map(([name, entry]) => {
    const filename = `${name}-${entry.version}.tar.gz`;
    fs.writeFileSync(
      path.join(sourcesDir, filename),
      entry.diskBytes ?? entry.bytes,
    );
    return {
      name,
      version: entry.version,
      ref: entry.ref ?? entry.version,
      url: `https://example.invalid/${filename}`,
      filename,
      sha256: _sha256(entry.bytes),
      sha512: entry.sha512 ?? _sha512(entry.bytes),
      license: entry.license ?? "MIT",
      licenseFile: entry.licenseFile ?? "LICENSE",
      ...(entry.capiVersion ? { capiVersion: entry.capiVersion } : {}),
      ...(entry.vendoredNotices
        ? { vendoredNotices: entry.vendoredNotices }
        : {}),
    };
  });

  return {
    duckdbVersion: "1.5.5",
    deploymentTarget: "15.0",
    extensions: REQUIRED_EXTENSIONS,
    buildOptions: {
      cmakeBuildType: "Release",
      extensionStaticBuild: true,
      disableExtensionLoad: true,
      spatialUseGeos: true,
      spatialUseNetwork: false,
    },
    sources,
    ...extraFields,
  };
}

/**
 * Creates a `buildRunner` that fills the staging directory with a synthetic
 * kit. Options can delay the build, observe it, or produce an invalid kit. Use
 * it to test `buildKit` without compiling, for example to count how often a
 * build runs.
 */
export function makeFakeBuildRunner(options = {}) {
  const {
    binaryTarget,
    extensions = REQUIRED_EXTENSIONS,
    omitGeosFromLinkFlags = false,
    onBuild,
    delayMs = 0,
  } = options;

  return async ({ target, stagingDir, workDir, inputDigest, inputs }) => {
    if (onBuild) {
      await onBuild({ target, stagingDir, workDir, inputDigest, inputs });
    }
    if (delayMs > 0) {
      await new Promise((resolve) => {
        setTimeout(resolve, delayMs);
      });
    }
    const kit = makeFixtureKitDirectory({
      rootDir: stagingDir,
      target,
      binaryTarget: binaryTarget ?? target,
      extensions,
      inputDigest,
      inputs,
      omitGeosFromLinkFlags,
    });
    return {
      extensions: kit.extensions,
      licenses: kit.licenses,
    };
  };
}

/**
 * Fake architecture inspector that reports `arm64` for any archive. Pass it as
 * `inspectArchs` when a test builds a synthetic kit, for example in cache
 * tests.
 */
export function fakeInspectArchs() {
  return ["arm64"];
}

/**
 * Fake symbol inspector that returns the valid fixture symbols for an archive.
 * Pass it as `inspectSymbols` when a test builds or validates a synthetic kit,
 * for example in cache tests.
 */
export function fakeInspectSymbols(archivePath) {
  return VALID_TEST_SYMBOLS[path.basename(archivePath)] ?? [];
}

/**
 * Fake GEOS inspector that reports the accepted CAPI version. Pass it as
 * `inspectGeosCapi` when a test builds or validates a synthetic kit, for
 * example in cache tests.
 */
export function fakeInspectGeosCapi() {
  return EXPECTED_GEOS_CAPI;
}

/**
 * Behavioral tests for the native DuckDB and spatial kit builder and validator.
 *
 * Covers pinned archive digest enforcement, input-digest cache invalidation,
 * damaged cache rejection, extension allowlisting, Mach-O target verification,
 * separate GEOS archive preservation, and atomic cache publication.
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { buildKit, validateKit } from "./build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CPU_TYPE_ARM64 = 0x0100000c;
const CPU_TYPE_X86_64 = 0x01000007;
const CPU_SUBTYPE_ARM64_ALL = 0;
const CPU_SUBTYPE_X86_64_ALL = 3;

const REQUIRED_EXTENSIONS = [
  "core_functions",
  "icu",
  "json",
  "parquet",
  "spatial",
];

const KIT_ARCHIVES = [
  "libduckdb_static.a",
  "libduckdb_generated_extension_loader.a",
  "libcore_functions_extension.a",
  "libparquet_extension.a",
  "libjson_extension.a",
  "libicu_extension.a",
  "libspatial_extension.a",
  "libgdal.a",
  "libproj.a",
  "libgeos_c.a",
  "libgeos.a",
  "libexpat.a",
  "libsqlite3.a",
  "libz.a",
];

const VALID_TEST_SYMBOLS = {
  "libduckdb_static.a": ["_duckdb_open", "_duckdb_query"],
  "libduckdb_generated_extension_loader.a": [
    "__ZN6duckdb22CoreFunctionsExtension4LoadERNS_15ExtensionLoaderE",
    "__ZN6duckdb16ParquetExtension4LoadERNS_15ExtensionLoaderE",
    "__ZN6duckdb13JsonExtension4LoadERNS_15ExtensionLoaderE",
    "__ZN6duckdb12IcuExtension4LoadERNS_15ExtensionLoaderE",
    "__ZN6duckdb16SpatialExtension4LoadERNS_15ExtensionLoaderE",
  ],
  "libspatial_extension.a": ["_spatial_duckdb_cpp_init"],
  "libgeos_c.a": ["_GEOSversion", "_GEOSBuffer_r"],
};

const FAKE_TOOLCHAIN = {
  compilerVersion: "Apple clang version 21.0.0 (test)",
  macosSdkVersion: "26.4",
  deploymentTarget: "15.0",
};

function _sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function _makeMachOArchive(target) {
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
  return Buffer.concat([Buffer.from("!<arch>\n", "ascii"), memberHeader, header, pad]);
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
    hash.update(`${relativePath}\0${fileBytes.length}\0${_sha256(fileBytes)}\n`);
  });
  return hash.digest("hex");
}

function _makeFixtureKitDirectory(options) {
  const {
    rootDir,
    target = "aarch64-apple-darwin",
    binaryTarget = target,
    extensions = REQUIRED_EXTENSIONS,
    inputDigest = "a".repeat(64),
    omitGeosFromLinkFlags = false,
  } = options;

  const includeDir = path.join(rootDir, "include");
  const libDir = path.join(rootDir, "lib");
  const projData = path.join(rootDir, "share", "proj");
  const licensesDir = path.join(rootDir, "licenses");

  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projData, { recursive: true });
  fs.mkdirSync(licensesDir, { recursive: true });

  fs.writeFileSync(path.join(includeDir, "duckdb.h"), "/* duckdb C header */\n");
  fs.writeFileSync(path.join(includeDir, "duckdb.hpp"), "/* duckdb C++ header */\n");
  fs.writeFileSync(path.join(projData, "proj.db"), "SQLite format 3\0");

  const archiveBytes = _makeMachOArchive(binaryTarget);
  KIT_ARCHIVES.forEach((archiveName) => {
    fs.writeFileSync(path.join(libDir, archiveName), archiveBytes);
  });

  const licensePath = path.join(licensesDir, "duckdb.txt");
  fs.writeFileSync(licensePath, "MIT License\n");

  const transitiveArchives = KIT_ARCHIVES.slice(1).filter((archiveName) => {
    if (omitGeosFromLinkFlags && archiveName.startsWith("libgeos")) {
      return false;
    }
    return true;
  });

  const linkFlags = [
    ...transitiveArchives.map((archiveName) => path.join(libDir, archiveName)),
    "-liconv",
    "-framework",
    "CoreFoundation",
    "-framework",
    "SystemConfiguration",
    "-lc++",
  ];

  const artifactDigest = _computeFixtureArtifactDigest(rootDir);
  const kit = {
    version: "1.5.5",
    target,
    inputDigest,
    artifactDigest,
    includeDir,
    library: path.join(libDir, "libduckdb_static.a"),
    linkFlags,
    extensions,
    projData,
    licenses: [
      {
        name: "duckdb",
        version: "1.5.5",
        license: "MIT",
        path: licensePath,
      },
    ],
    sdk: FAKE_TOOLCHAIN,
  };

  fs.writeFileSync(path.join(rootDir, "kit.json"), `${JSON.stringify(kit, null, 2)}\n`);
  return kit;
}

function _makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function _makeTestInputs(cacheDir, payloadByName) {
  const sourcesDir = path.join(cacheDir, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const sources = Object.entries(payloadByName).map(([name, entry]) => {
    const filename = `${name}-${entry.version}.tar.gz`;
    fs.writeFileSync(path.join(sourcesDir, filename), entry.diskBytes ?? entry.bytes);
    return {
      name,
      version: entry.version,
      ref: entry.ref ?? entry.version,
      url: `https://example.invalid/${filename}`,
      filename,
      sha256: _sha256(entry.bytes),
      license: entry.license ?? "MIT",
      licenseFile: entry.licenseFile ?? "LICENSE",
    };
  });

  return {
    duckdbVersion: "1.5.5",
    deploymentTarget: "15.0",
    extensions: REQUIRED_EXTENSIONS,
    sources,
  };
}

function _makeFakeBuildRunner(options = {}) {
  const {
    binaryTarget,
    extensions = REQUIRED_EXTENSIONS,
    omitGeosFromLinkFlags = false,
    onBuild,
  } = options;

  return async ({ target, stagingDir, inputDigest }) => {
    if (onBuild) {
      onBuild({ target, stagingDir, inputDigest });
    }
    const kit = _makeFixtureKitDirectory({
      rootDir: stagingDir,
      target,
      binaryTarget: binaryTarget ?? target,
      extensions,
      inputDigest,
      omitGeosFromLinkFlags,
    });
    return {
      extensions: kit.extensions,
      licenses: kit.licenses,
    };
  };
}

function _fakeInspectSymbols(archivePath) {
  return VALID_TEST_SYMBOLS[path.basename(archivePath)] ?? [];
}

describe("native DuckDB kit builder and validator", () => {
  it("rejects changed archive bytes", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-changed-bytes-");
    t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("expected-duckdb-archive-bytes"),
        diskBytes: Buffer.from("tampered-duckdb-archive-bytes"),
      },
    });

    const changedInput = {
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner(),
    };

    await assert.rejects(buildKit(changedInput), /digest/i);
  });

  it("rejects unexpected extension or architecture", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-validate-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const withExcel = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "with-excel"),
      target: "aarch64-apple-darwin",
      extensions: [...REQUIRED_EXTENSIONS, "excel"],
    });

    const otherCpu = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "other-cpu"),
      target: "aarch64-apple-darwin",
      binaryTarget: "x86_64-apple-darwin",
    });

    assert.throws(() => validateKit(withExcel), /extension/i);
    assert.throws(() => validateKit(otherCpu), /target/i);
  });

  it("rejects kit when expected target disagrees with manifest target", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-expected-target-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const x64Kit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "x64-kit"),
      target: "x86_64-apple-darwin",
      binaryTarget: "x86_64-apple-darwin",
    });

    assert.throws(
      () =>
        validateKit(x64Kit, {
          expectedTarget: "aarch64-apple-darwin",
          inspectSymbols: _fakeInspectSymbols,
        }),
      /target/i,
    );
  });

  it("rejects missing required extension or linked disallowed extension symbol", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-ext-symbols-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const withoutSpatial = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "without-spatial"),
      extensions: ["core_functions", "icu", "json", "parquet"],
    });

    assert.throws(
      () => validateKit(withoutSpatial, { inspectSymbols: _fakeInspectSymbols }),
      /extension/i,
    );

    const hiddenExcel = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "hidden-excel"),
      extensions: REQUIRED_EXTENSIONS,
    });

    const symbolsWithExcel = (archivePath) => {
      if (path.basename(archivePath) === "libduckdb_generated_extension_loader.a") {
        return [
          ...VALID_TEST_SYMBOLS["libduckdb_generated_extension_loader.a"],
          "__ZN6duckdb14ExcelExtension4LoadERNS_15ExtensionLoaderE",
        ];
      }
      return _fakeInspectSymbols(archivePath);
    };

    assert.throws(
      () => validateKit(hiddenExcel, { inspectSymbols: symbolsWithExcel }),
      /extension/i,
    );
  });

  it("rejects kit when GEOS is missing as a separate linkable archive", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-geos-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const mergedGeosKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "merged-geos"),
      omitGeosFromLinkFlags: true,
    });

    assert.throws(
      () => validateKit(mergedGeosKit, { inspectSymbols: _fakeInspectSymbols }),
      /geos/i,
    );

    const symbolsWithMergedGeos = (archivePath) => {
      if (path.basename(archivePath) === "libduckdb_static.a") {
        return [...VALID_TEST_SYMBOLS["libduckdb_static.a"], "_GEOSversion"];
      }
      return _fakeInspectSymbols(archivePath);
    };

    const separateArchiveKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "geos-in-core"),
    });

    assert.throws(
      () =>
        validateKit(separateArchiveKit, {
          inspectSymbols: symbolsWithMergedGeos,
        }),
      /geos/i,
    );
  });

  it("invalidates cached kit when an input digest changes and reuses cache when unchanged", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-cache-");
    t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

    const inputsV1 = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("archive-v1"),
      },
    });

    let buildCount = 0;
    const onBuild = () => {
      buildCount += 1;
    };

    const firstKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsV1,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 1);

    const warmKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsV1,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 1);
    assert.equal(warmKit.inputDigest, firstKit.inputDigest);
    assert.equal(warmKit.artifactDigest, firstKit.artifactDigest);

    const inputsV2 = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("archive-v2-changed"),
      },
    });

    const rebuiltKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsV2,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 2);
    assert.notEqual(rebuiltKit.inputDigest, firstKit.inputDigest);
  });

  it("rejects damaged cached kit when a published archive is modified", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-damaged-");
    t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("valid-source-bytes"),
      },
    });

    const publishedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner(),
    });

    fs.appendFileSync(publishedKit.library, Buffer.from("corrupted"));

    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        inputsOverride,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: _fakeInspectSymbols,
        buildRunner: _makeFakeBuildRunner(),
      }),
      /digest/i,
    );
  });

  it("does not publish cache directory when staged build fails validation", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-atomic-");
    t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("valid-source-bytes"),
      },
    });

    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        inputsOverride,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: _fakeInspectSymbols,
        buildRunner: _makeFakeBuildRunner({ binaryTarget: "x86_64-apple-darwin" }),
      }),
      /target/i,
    );

    const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
    const entries = fs.existsSync(versionDir) ? fs.readdirSync(versionDir) : [];
    assert.deepEqual(entries, []);
  });

  it("pins DuckDB 1.5.5, matching spatial revision, and offline extensions config", () => {
    const inputsPath = path.join(__dirname, "inputs.json");
    const extensionsCmakePath = path.join(__dirname, "extensions.cmake");

    const inputs = JSON.parse(fs.readFileSync(inputsPath, "utf8"));
    assert.equal(inputs.duckdbVersion, "1.5.5");
    assert.equal(inputs.deploymentTarget, "15.0");
    assert.deepEqual([...inputs.extensions].sort(), REQUIRED_EXTENSIONS);

    const sourceNames = inputs.sources.map((source) => source.name);
    assert.ok(sourceNames.includes("duckdb"));
    assert.ok(sourceNames.includes("duckdb-spatial"));
    assert.ok(sourceNames.includes("geos"));
    assert.ok(sourceNames.includes("proj"));
    assert.ok(sourceNames.includes("gdal"));

    inputs.sources.forEach((source) => {
      assert.match(source.sha256, /^[0-9a-f]{64}$/);
      assert.ok(source.url.startsWith("https://"));
    });

    const cmakeText = fs.readFileSync(extensionsCmakePath, "utf8");
    assert.match(cmakeText, /duckdb_extension_load\(core_functions\)/);
    assert.match(cmakeText, /duckdb_extension_load\(parquet\)/);
    assert.match(cmakeText, /duckdb_extension_load\(json\)/);
    assert.match(cmakeText, /duckdb_extension_load\(icu\)/);
    assert.match(cmakeText, /duckdb_extension_load\(spatial/);
    assert.doesNotMatch(cmakeText, /GIT_URL/);
  });
});

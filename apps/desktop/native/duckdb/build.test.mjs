/**
 * Behavioral tests for the native DuckDB and spatial kit builder and validator.
 *
 * Covers pinned archive digest enforcement, input-digest cache invalidation,
 * damaged cache rejection, extension allowlisting, Mach-O target verification,
 * archive inventory and containment checks, separate GEOS archive preservation,
 * and atomic cache publication.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
  "libduckdb.a",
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
  "libduckdb.a": ["_duckdb_open", "_duckdb_query"],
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

const FAKE_TOOLCHAIN = {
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

function _makeFixtureKitDirectory(options) {
  const {
    rootDir,
    target = "aarch64-apple-darwin",
    binaryTarget = target,
    extensions = REQUIRED_EXTENSIONS,
    inputDigest = "a".repeat(64),
    omitGeosFromLinkFlags = false,
    extraArchives = [],
    omitArchiveNames = [],
    overrideLinkFlags,
    overrideIncludeDir,
    overrideProjData,
    overrideLicensePath,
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

  const archiveBytes = _makeMachOArchive(binaryTarget);
  [...KIT_ARCHIVES, ...extraArchives].forEach((archiveName) => {
    fs.writeFileSync(path.join(libDir, archiveName), archiveBytes);
  });

  const licensePath = path.join(licensesDir, "duckdb.txt");
  fs.writeFileSync(licensePath, "MIT License\n");

  const transitiveArchives = [
    ...KIT_ARCHIVES.slice(1),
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

  const linkFlags = overrideLinkFlags ?? [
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
    includeDir: overrideIncludeDir ?? includeDir,
    library: path.join(libDir, "libduckdb.a"),
    linkFlags,
    extensions,
    projData: overrideProjData ?? projData,
    licenses: [
      {
        name: "duckdb",
        version: "1.5.5",
        license: "MIT",
        path: overrideLicensePath ?? licensePath,
      },
    ],
    sdk: {
      deploymentTarget: FAKE_TOOLCHAIN.deploymentTarget,
      macosSdkVersion: FAKE_TOOLCHAIN.macosSdkVersion,
      compilerVersion: FAKE_TOOLCHAIN.compilerVersion,
    },
  };

  fs.writeFileSync(
    path.join(rootDir, "kit.json"),
    `${JSON.stringify(kit, null, 2)}\n`,
  );
  return kit;
}

function _makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function _makeTestInputs(cacheDir, payloadByName, extraFields = {}) {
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
      license: entry.license ?? "MIT",
      licenseFile: entry.licenseFile ?? "LICENSE",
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

  it("rejects unlisted or missing extension classes in loader symbols", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-ext-symbols-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const withoutSpatial = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "without-spatial"),
      extensions: ["core_functions", "icu", "json", "parquet"],
    });

    assert.throws(
      () =>
        validateKit(withoutSpatial, { inspectSymbols: _fakeInspectSymbols }),
      /extension/i,
    );

    const hiddenUnlisted = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "hidden-unlisted"),
      extensions: REQUIRED_EXTENSIONS,
    });

    const symbolsWithUnlistedStatic = (archivePath) => {
      if (
        path.basename(archivePath) === "libduckdb_generated_extension_loader.a"
      ) {
        return [
          ...VALID_TEST_SYMBOLS["libduckdb_generated_extension_loader.a"],
          "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_23CustomUnlistedExtensionEEEvv",
        ];
      }
      return _fakeInspectSymbols(archivePath);
    };

    assert.throws(
      () =>
        validateKit(hiddenUnlisted, {
          inspectSymbols: symbolsWithUnlistedStatic,
        }),
      /extension/i,
    );

    const symbolsWithUnlistedLoad = (archivePath) => {
      if (
        path.basename(archivePath) === "libduckdb_generated_extension_loader.a"
      ) {
        return [
          ...VALID_TEST_SYMBOLS["libduckdb_generated_extension_loader.a"],
          "__ZN6duckdb18ArbitraryExtension4LoadERNS_15ExtensionLoaderE",
        ];
      }
      return _fakeInspectSymbols(archivePath);
    };

    assert.throws(
      () =>
        validateKit(hiddenUnlisted, {
          inspectSymbols: symbolsWithUnlistedLoad,
        }),
      /extension/i,
    );
  });

  it("rejects linkFlags with extra, missing, duplicate, or invalid archive entries", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-linkflags-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const withExtraArchive = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "extra-archive"),
      extraArchives: ["libunexpected_extension.a"],
    });

    assert.throws(
      () =>
        validateKit(withExtraArchive, { inspectSymbols: _fakeInspectSymbols }),
      /archive/i,
    );

    const withMissingArchive = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "missing-archive"),
      omitArchiveNames: ["libgdal.a"],
    });

    assert.throws(
      () =>
        validateKit(withMissingArchive, {
          inspectSymbols: _fakeInspectSymbols,
        }),
      /archive/i,
    );

    const baseKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "non-string-flag"),
    });
    const withDuplicateArchive = {
      ...baseKit,
      linkFlags: [
        ...baseKit.linkFlags,
        path.join(tempDir, "non-string-flag", "lib", "libz.a"),
      ],
    };

    assert.throws(
      () =>
        validateKit(withDuplicateArchive, {
          inspectSymbols: _fakeInspectSymbols,
        }),
      /duplicate|archive/i,
    );

    const withEmptyFlag = {
      ...baseKit,
      linkFlags: [...baseKit.linkFlags, ""],
    };

    assert.throws(
      () => validateKit(withEmptyFlag, { inspectSymbols: _fakeInspectSymbols }),
      /linkFlags/i,
    );

    const withoutCoreFoundation = {
      ...baseKit,
      linkFlags: baseKit.linkFlags.filter((flag) => flag !== "CoreFoundation"),
    };

    assert.throws(
      () =>
        validateKit(withoutCoreFoundation, {
          inspectSymbols: _fakeInspectSymbols,
        }),
      /linkFlags|framework/i,
    );
  });

  it("rejects manifest paths that escape kitDir or fail expectedKitDir", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-escape-");
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

    const outsideInclude = path.join(tempDir, "outside-include");
    const outsideProj = path.join(tempDir, "outside-proj");
    const outsideLicense = path.join(tempDir, "outside-license.txt");
    fs.mkdirSync(outsideInclude, { recursive: true });
    fs.mkdirSync(outsideProj, { recursive: true });
    fs.writeFileSync(path.join(outsideInclude, "duckdb.h"), "");
    fs.writeFileSync(path.join(outsideInclude, "duckdb.hpp"), "");
    fs.writeFileSync(path.join(outsideProj, "proj.db"), "SQLite format 3\0");
    fs.writeFileSync(outsideLicense, "MIT\n");

    const escapedIncludeKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-include"),
      overrideIncludeDir: outsideInclude,
    });
    assert.throws(
      () =>
        validateKit(escapedIncludeKit, { inspectSymbols: _fakeInspectSymbols }),
      /kit directory|inside/i,
    );

    const escapedProjKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-proj"),
      overrideProjData: outsideProj,
    });
    assert.throws(
      () =>
        validateKit(escapedProjKit, { inspectSymbols: _fakeInspectSymbols }),
      /kit directory|inside/i,
    );

    const escapedLicenseKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-license"),
      overrideLicensePath: outsideLicense,
    });
    assert.throws(
      () =>
        validateKit(escapedLicenseKit, { inspectSymbols: _fakeInspectSymbols }),
      /kit directory|inside/i,
    );

    const validKitDir = path.join(tempDir, "valid-kit");
    const validKit = _makeFixtureKitDirectory({ rootDir: validKitDir });
    assert.throws(
      () =>
        validateKit(validKit, {
          expectedKitDir: path.join(tempDir, "other-kit-dir"),
          inspectSymbols: _fakeInspectSymbols,
        }),
      /kit directory|inside/i,
    );
  });

  it("rejects kit when GEOS is missing or defined inside duckdb, spatial, or gdal", (t) => {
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

    const separateArchiveKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "geos-in-forbidden"),
    });

    ["libduckdb.a", "libspatial_extension.a", "libgdal.a"].forEach(
      (archiveName) => {
        const symbolsWithMergedGeos = (archivePath) => {
          if (path.basename(archivePath) === archiveName) {
            return [..._fakeInspectSymbols(archivePath), "_GEOSversion"];
          }
          return _fakeInspectSymbols(archivePath);
        };

        assert.throws(
          () =>
            validateKit(separateArchiveKit, {
              inspectSymbols: symbolsWithMergedGeos,
            }),
          /geos/i,
        );
      },
    );
  });

  it("invalidates cached kit when inputs or buildOptions change and reuses warm cache", async (t) => {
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
    assert.equal(path.basename(firstKit.library), "libduckdb.a");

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

    const inputsDebugOption = {
      ...inputsV2,
      buildOptions: {
        ...inputsV2.buildOptions,
        cmakeBuildType: "RelWithDebInfo",
      },
    };

    const debugKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsDebugOption,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 3);
    assert.notEqual(debugKit.inputDigest, rebuiltKit.inputDigest);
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

  it("rejects cached kit whose manifest points to another directory", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-wrong-dir-");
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

    const decoyDir = path.join(cacheDir, "decoy-kit");
    const decoyKit = _makeFixtureKitDirectory({
      rootDir: decoyDir,
      inputDigest: publishedKit.inputDigest,
    });
    const publishedKitJson = path.join(
      path.dirname(path.dirname(publishedKit.library)),
      "kit.json",
    );
    fs.writeFileSync(
      publishedKitJson,
      `${JSON.stringify(decoyKit, null, 2)}\n`,
    );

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
      /kit directory|inside/i,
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
        buildRunner: _makeFakeBuildRunner({
          binaryTarget: "x86_64-apple-darwin",
        }),
      }),
      /target/i,
    );

    const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
    const entries = fs.existsSync(versionDir) ? fs.readdirSync(versionDir) : [];
    assert.deepEqual(entries, []);
  });

  it("rejects missing extensions.cmake and drifted commit metadata", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-metadata-");
    t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        ref: "d8cdaa33fda8df955cc76ef58a280f68f4cd43fa",
        bytes: Buffer.from("duckdb-bytes"),
      },
      "duckdb-spatial": {
        version: "eb1e57c9d92c",
        ref: "eb1e57c9d92c0f3f76eb03eaa52c315090f328cc",
        bytes: Buffer.from("spatial-bytes"),
      },
    });

    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        extensionsCmakePath: path.join(cacheDir, "does-not-exist.cmake"),
        inputsOverride,
        toolchainOverride: FAKE_TOOLCHAIN,
      }),
      /extensions/i,
    );

    const driftedInputs = {
      ...inputsOverride,
      duckdbCommit: "0000000000000000000000000000000000000000",
    };

    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        inputsOverride: driftedInputs,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: _fakeInspectSymbols,
        buildRunner: _makeFakeBuildRunner(),
      }),
      /commit|ref/i,
    );
  });

  it("completes warm cache lookup when ninja is absent from PATH", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-no-ninja-");
    t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("warm-no-ninja-bytes"),
      },
    });
    const inputsFile = path.join(cacheDir, "inputs.json");
    fs.writeFileSync(inputsFile, JSON.stringify(inputsOverride, null, 2));

    const published = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      inputsPath: inputsFile,
      offline: true,
      inspectSymbols: _fakeInspectSymbols,
      buildRunner: _makeFakeBuildRunner(),
    });

    const probeScript = `
      import { buildKit } from ${JSON.stringify(path.join(__dirname, "build.mjs"))};
      const symbols = ${JSON.stringify(VALID_TEST_SYMBOLS)};
      const kit = await buildKit({
        target: "aarch64-apple-darwin",
        cacheDir: ${JSON.stringify(cacheDir)},
        inputsPath: ${JSON.stringify(inputsFile)},
        offline: true,
        inspectSymbols: (p) => symbols[p.split("/").pop()] ?? [],
      });
      process.stdout.write(kit.inputDigest);
    `;

    const output = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", probeScript],
      {
        encoding: "utf8",
        env: { PATH: "/usr/bin:/bin" },
      },
    ).trim();

    assert.equal(output, published.inputDigest);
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

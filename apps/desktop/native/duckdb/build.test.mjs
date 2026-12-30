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
} from "./build.mjs";
import {
  getExpectedLicenseEntriesFromInputs,
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
} from "./recipeHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_INPUTS = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "inputs.json"), "utf8"),
);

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

const EXPECTED_GEOS_CAPI = "3.14.2dev-CAPI-1.20.5";

const VALID_TEST_SYMBOLS = {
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

function _sha512(content) {
  return crypto.createHash("sha512").update(content).digest("hex");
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

  const archiveBytes = _makeMachOArchive(binaryTarget);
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

function _makeFakeBuildRunner(options = {}) {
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
    const kit = _makeFixtureKitDirectory({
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

function _fakeInspectArchs() {
  return ["arm64"];
}

function _fakeInspectSymbols(archivePath) {
  return VALID_TEST_SYMBOLS[path.basename(archivePath)] ?? [];
}

function _fakeInspectGeosCapi() {
  return EXPECTED_GEOS_CAPI;
}

function _getDeadPid() {
  const child = spawnSync(process.execPath, ["-e", ""], {
    stdio: "ignore",
  });
  assert.equal(child.status, 0);
  assert.equal(typeof child.pid, "number");
  assert.throws(
    () => {
      process.kill(child.pid, 0);
    },
    { code: "ESRCH" },
  );
  return child.pid;
}

async function _waitForFiles(filePaths, deadlineMs) {
  if (filePaths.every((filePath) => fs.existsSync(filePath))) {
    return;
  }
  if (Date.now() > deadlineMs) {
    throw new Error(
      `Timed out waiting for readiness files: ${filePaths.join(", ")}`,
    );
  }
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
  return _waitForFiles(filePaths, deadlineMs);
}

function _runChildNodeScript(script, options = {}) {
  const { timeoutMs = 4000 } = options;
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", script],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    const stdoutChunks = [];
    const stderrChunks = [];
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (exitCode, signal) => {
      clearTimeout(timer);
      resolve({
        exitCode,
        signal,
        timedOut,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        elapsedMs: Date.now() - startedAt,
      });
    });
  });
}

function _makeChildBuildScript(options) {
  const {
    cacheDir,
    inputsFile,
    templateDir,
    buildLogPath,
    delayMs = 0,
    concurrency = 1,
    readyFile,
    goFile,
  } = options;

  return `
    import fs from "node:fs";
    import path from "node:path";
    import { buildKit } from ${JSON.stringify(path.join(MODULE_DIR, "build.mjs"))};

    const templateDir = ${JSON.stringify(templateDir)};
    const templateKit = JSON.parse(
      fs.readFileSync(path.join(templateDir, "kit.json"), "utf8"),
    );
    const symbols = ${JSON.stringify(VALID_TEST_SYMBOLS)};
    const buildLogPath = ${JSON.stringify(buildLogPath)};
    const delayMs = ${JSON.stringify(delayMs)};
    const readyFile = ${readyFile ? JSON.stringify(readyFile) : "undefined"};
    const goFile = ${goFile ? JSON.stringify(goFile) : "undefined"};

    async function _waitForGo(filePath) {
      if (fs.existsSync(filePath)) {
        return;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 5);
      });
      return _waitForGo(filePath);
    }

    if (readyFile && goFile) {
      fs.writeFileSync(readyFile, String(process.pid), "utf8");
      await _waitForGo(goFile);
    }

    let startedAt = Date.now();

    const buildOpts = {
      target: "aarch64-apple-darwin",
      cacheDir: ${JSON.stringify(cacheDir)},
      inputsPath: ${JSON.stringify(inputsFile)},
      offline: true,
      toolchainOverride: ${JSON.stringify(FAKE_TOOLCHAIN)},
      inspectArchs: () => ["arm64"],
      inspectSymbols: (archivePath) => symbols[path.basename(archivePath)] ?? [],
      inspectGeosCapi: () => ${JSON.stringify(EXPECTED_GEOS_CAPI)},
      buildRunner: async ({ stagingDir, workDir }) => {
        fs.appendFileSync(
          buildLogPath,
          \`\${process.pid}:\${Date.now() - startedAt}\\n\`,
          "utf8",
        );
        fs.mkdirSync(workDir, { recursive: true });
        fs.writeFileSync(path.join(workDir, "scratch.txt"), "active");
        if (delayMs > 0) {
          await new Promise((resolve) => {
            setTimeout(resolve, delayMs);
          });
        }
        ["include", "lib", "share", "licenses"].forEach((sub) => {
          fs.cpSync(path.join(templateDir, sub), path.join(stagingDir, sub), {
            recursive: true,
          });
        });
        return {
          extensions: templateKit.extensions,
          licenses: templateKit.licenses.map((entry) => ({
            ...entry,
            path: path.join(stagingDir, path.relative(templateDir, entry.path)),
          })),
        };
      },
    };

    startedAt = Date.now();
    const kits = await Promise.all(
      Array.from({ length: ${JSON.stringify(concurrency)} }, () =>
        buildKit(buildOpts),
      ),
    );
    const elapsedMs = Date.now() - startedAt;
    process.stdout.write(
      JSON.stringify({
        elapsedMs,
        kits: kits.map((kit) => ({
          inputDigest: kit.inputDigest,
          artifactDigest: kit.artifactDigest,
        })),
      }),
    );
  `;
}

async function _prepareCacheMissKey(options) {
  const { cacheDir, inputsOverride } = options;
  const seedKit = await buildKit({
    target: "aarch64-apple-darwin",
    cacheDir,
    offline: true,
    inputsOverride,
    toolchainOverride: FAKE_TOOLCHAIN,
    inspectArchs: _fakeInspectArchs,
    inspectSymbols: _fakeInspectSymbols,
    inspectGeosCapi: _fakeInspectGeosCapi,
    buildRunner: _makeFakeBuildRunner(),
  });
  const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
  const finalKitDir = path.join(versionDir, seedKit.inputDigest);
  const workParent = path.join(
    cacheDir,
    "work",
    "aarch64-apple-darwin",
    "1.5.5",
  );
  fs.rmSync(finalKitDir, { recursive: true, force: true });
  return {
    inputDigest: seedKit.inputDigest,
    versionDir,
    finalKitDir,
    workParent,
  };
}

describe("native DuckDB kit builder and validator", () => {
  it("rejects changed archive bytes", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-changed-bytes-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner(),
    };

    await assert.rejects(buildKit(changedInput), /digest/i);
  });

  it("rejects unexpected extension or architecture", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-validate-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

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

    assert.throws(
      () =>
        validateKit(withExcel, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /extension/i,
    );
    assert.throws(
      () =>
        validateKit(otherCpu, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /target/i,
    );
  });

  it("rejects kit when expected target disagrees with manifest target", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-expected-target-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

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
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /target/i,
    );
  });

  it("rejects unlisted or missing extension classes in loader symbols", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-ext-symbols-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const withoutSpatial = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "without-spatial"),
      extensions: ["core_functions", "icu", "json", "parquet"],
    });

    assert.throws(
      () =>
        validateKit(withoutSpatial, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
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
          inspectGeosCapi: _fakeInspectGeosCapi,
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
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /extension/i,
    );
  });

  it("rejects linkFlags with extra, missing, duplicate, reordered, framework, or invalid entries", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-linkflags-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const withExtraArchive = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "extra-archive"),
      extraArchives: ["libunexpected_extension.a"],
    });

    assert.throws(
      () =>
        validateKit(withExtraArchive, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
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
          inspectGeosCapi: _fakeInspectGeosCapi,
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
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /duplicate|archive/i,
    );

    const withEmptyFlag = {
      ...baseKit,
      linkFlags: [...baseKit.linkFlags, ""],
    };

    assert.throws(
      () =>
        validateKit(withEmptyFlag, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /linkFlags/i,
    );

    const withFrameworkFlags = {
      ...baseKit,
      linkFlags: [
        ...baseKit.linkFlags.slice(0, -1),
        "-framework",
        "CoreFoundation",
        "-lc++",
      ],
    };
    assert.throws(
      () =>
        validateKit(withFrameworkFlags, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /linkFlags|unexpected/i,
    );

    const geosCIndex = baseKit.linkFlags.findIndex((flag) =>
      flag.endsWith("libgeos_c.a"),
    );
    const geosCppIndex = baseKit.linkFlags.findIndex((flag) =>
      flag.endsWith("libgeos.a"),
    );
    const reorderedFlags = [...baseKit.linkFlags];
    reorderedFlags[geosCIndex] = baseKit.linkFlags[geosCppIndex];
    reorderedFlags[geosCppIndex] = baseKit.linkFlags[geosCIndex];

    assert.throws(
      () =>
        validateKit(
          { ...baseKit, linkFlags: reorderedFlags },
          {
            inspectSymbols: _fakeInspectSymbols,
            inspectGeosCapi: _fakeInspectGeosCapi,
          },
        ),
      /order|linkFlags/i,
    );
  });

  it("rejects missing or empty notices, drifted SDK metadata, RegisterOGRXLSX, and wrong GEOS CAPI", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-strict-validate-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const missingVendoredNotice = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "missing-notice"),
      dropLicenseName: "duckdb/mbedtls",
    });
    assert.throws(
      () =>
        validateKit(missingVendoredNotice, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /license|notice|mbedtls/i,
    );

    const emptyNotice = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "empty-notice"),
      emptyLicenseName: "geos",
    });
    assert.throws(
      () =>
        validateKit(emptyNotice, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /empty|license/i,
    );

    const driftedDeploymentTarget = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "drifted-sdk"),
      overrideSdk: {
        deploymentTarget: "14.0",
        macosSdkVersion: FAKE_TOOLCHAIN.macosSdkVersion,
        compilerVersion: FAKE_TOOLCHAIN.compilerVersion,
      },
    });
    assert.throws(
      () =>
        validateKit(driftedDeploymentTarget, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /deploymentTarget|sdk/i,
    );

    const missingSdk = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "missing-sdk"),
      overrideSdk: null,
    });
    assert.throws(
      () =>
        validateKit(missingSdk, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /sdk/i,
    );

    const validKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "valid-for-symbol-checks"),
    });

    const symbolsWithXlsx = (archivePath) => {
      if (path.basename(archivePath) === "libgdal.a") {
        return [...VALID_TEST_SYMBOLS["libgdal.a"], "_RegisterOGRXLSX"];
      }
      return _fakeInspectSymbols(archivePath);
    };
    assert.throws(
      () =>
        validateKit(validKit, {
          inspectSymbols: symbolsWithXlsx,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /RegisterOGRXLSX|xlsx/i,
    );

    assert.throws(
      () =>
        validateKit(validKit, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: () => "3.14.1-CAPI-1.20.4",
        }),
      /GEOS CAPI|3\.14\.2dev-CAPI-1\.20\.5/i,
    );
  });

  it("rejects tampered artifactDigest, missing kit.json, and conflicting target in loadAndValidateKitFromPath", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-loader-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    assert.throws(
      () =>
        loadAndValidateKitFromPath(path.join(tempDir, "absent", "kit.json"), {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /not found|manifest/i,
    );

    const kitDir = path.join(tempDir, "valid-kit");
    const validKit = _makeFixtureKitDirectory({
      rootDir: kitDir,
      target: "aarch64-apple-darwin",
    });

    const loaded = loadAndValidateKitFromPath(kitDir, {
      expectedTarget: "aarch64-apple-darwin",
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
    });
    assert.equal(loaded.artifactDigest, validKit.artifactDigest);

    assert.throws(
      () =>
        loadAndValidateKitFromPath(path.join(kitDir, "kit.json"), {
          expectedTarget: "x86_64-apple-darwin",
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /target/i,
    );

    const tamperedManifest = {
      ...validKit,
      artifactDigest: "0".repeat(64),
    };
    fs.writeFileSync(
      path.join(kitDir, "kit.json"),
      `${JSON.stringify(tamperedManifest, null, 2)}\n`,
    );
    assert.throws(
      () =>
        loadAndValidateKitFromPath(path.join(kitDir, "kit.json"), {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /digest/i,
    );
  });

  it("rejects manifest paths that escape kitDir or fail expectedKitDir", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-escape-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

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
        validateKit(escapedIncludeKit, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );

    const escapedProjKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-proj"),
      overrideProjData: outsideProj,
    });
    assert.throws(
      () =>
        validateKit(escapedProjKit, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );

    const escapedLicenseKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-license"),
      overrideLicensePath: outsideLicense,
    });
    assert.throws(
      () =>
        validateKit(escapedLicenseKit, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );

    const validKitDir = path.join(tempDir, "valid-kit");
    const validKit = _makeFixtureKitDirectory({ rootDir: validKitDir });
    assert.throws(
      () =>
        validateKit(validKit, {
          expectedKitDir: path.join(tempDir, "other-kit-dir"),
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );
  });

  it("rejects kit when GEOS is missing or defined inside duckdb, spatial, or gdal", (t) => {
    const tempDir = _makeTempDir("duckdb-kit-geos-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const mergedGeosKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "merged-geos"),
      omitGeosFromLinkFlags: true,
    });

    assert.throws(
      () =>
        validateKit(mergedGeosKit, {
          inspectSymbols: _fakeInspectSymbols,
          inspectGeosCapi: _fakeInspectGeosCapi,
        }),
      /geos/i,
    );

    const separateArchiveKit = _makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "geos-in-forbidden"),
    });

    ["libduckdb_static.a", "libspatial_extension.a", "libgdal.a"].forEach(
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
              inspectGeosCapi: _fakeInspectGeosCapi,
            }),
          /geos/i,
        );
      },
    );
  });

  it("invalidates cached kit when inputs, recipe, sha512, vendoredNotices, or buildOptions change and records build timing", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-cache-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 1);
    assert.equal(path.basename(firstKit.library), "libduckdb_static.a");
    assert.equal(firstKit.linkFlags.includes("CoreFoundation"), false);
    assert.equal(firstKit.linkFlags.includes("SystemConfiguration"), false);
    assert.equal(typeof firstKit.build.durationMs, "number");
    assert.ok(firstKit.build.durationMs >= 0);
    assert.ok(firstKit.build.jobs >= 1);
    assert.equal(typeof firstKit.build.loadAverage, "number");

    const warmKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsV1,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 1);
    assert.equal(warmKit.inputDigest, firstKit.inputDigest);
    assert.equal(warmKit.artifactDigest, firstKit.artifactDigest);
    assert.deepEqual(warmKit.build, firstKit.build);

    const recipeChangedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsV1,
      toolchainOverride: FAKE_TOOLCHAIN,
      recipeSha256Override: "b".repeat(64),
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 2);
    assert.notEqual(recipeChangedKit.inputDigest, firstKit.inputDigest);

    const noticeChangedInputs = {
      ...inputsV1,
      sources: inputsV1.sources.map((source) => ({
        ...source,
        vendoredNotices: [
          {
            id: "fmt",
            version: "6.1.2",
            license: "MIT",
            sourceRelativePath: "third_party/fmt/LICENSE",
          },
        ],
      })),
    };
    const noticeChangedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: noticeChangedInputs,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 3);
    assert.notEqual(noticeChangedKit.inputDigest, firstKit.inputDigest);

    const noticeVersionChangedInputs = {
      ...inputsV1,
      sources: inputsV1.sources.map((source) => ({
        ...source,
        vendoredNotices: [
          {
            id: "fmt",
            version: "6.1.3",
            license: "MIT",
            sourceRelativePath: "third_party/fmt/LICENSE",
          },
        ],
      })),
    };
    const noticeVersionChangedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: noticeVersionChangedInputs,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 4);
    assert.notEqual(
      noticeVersionChangedKit.inputDigest,
      noticeChangedKit.inputDigest,
    );

    const inputsWithoutSha512 = {
      ...inputsV1,
      sources: inputsV1.sources.map((source) => {
        const { sha512: _omitted, ...rest } = source;
        return rest;
      }),
    };
    const sha512DigestChangedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride: inputsWithoutSha512,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 5);
    assert.notEqual(sha512DigestChangedKit.inputDigest, firstKit.inputDigest);

    const sha512ChangedInputs = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("archive-v1"),
        sha512: "c".repeat(128),
      },
    });
    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        inputsOverride: sha512ChangedInputs,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: _fakeInspectSymbols,
        inspectGeosCapi: _fakeInspectGeosCapi,
        buildRunner: _makeFakeBuildRunner({ onBuild }),
      }),
      /SHA-512/i,
    );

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
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 6);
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
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 7);
    assert.notEqual(debugKit.inputDigest, rebuiltKit.inputDigest);
  });

  it("invalidates cached kit when targetConfig or repoLicenseFile bytes change without recipeSha256Override", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-real-recipe-");
    const recipeCopyDir = _makeTempDir("duckdb-kit-recipe-copy-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
      fs.rmSync(recipeCopyDir, { recursive: true, force: true });
    });

    ["recipeHelpers.mjs", "buildNativeKit.mjs"].forEach((fileName) => {
      fs.copyFileSync(
        path.join(MODULE_DIR, fileName),
        path.join(recipeCopyDir, fileName),
      );
    });
    fs.cpSync(
      path.join(MODULE_DIR, "licenses"),
      path.join(recipeCopyDir, "licenses"),
      { recursive: true },
    );

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("real-recipe-archive-bytes"),
        vendoredNotices: [
          {
            id: "protozero",
            version: "1.7.1",
            license: "BSD-2-Clause",
            repoLicenseFile: "licenses/protozero.txt",
          },
        ],
      },
    });

    let buildCount = 0;
    const onBuild = () => {
      buildCount += 1;
    };

    const baselineKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      recipeModuleDir: recipeCopyDir,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });
    assert.equal(buildCount, 1);

    const warmKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      recipeModuleDir: recipeCopyDir,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });
    assert.equal(buildCount, 1);
    assert.equal(warmKit.inputDigest, baselineKit.inputDigest);

    const noticeCopyPath = path.join(
      recipeCopyDir,
      "licenses",
      "protozero.txt",
    );
    fs.appendFileSync(noticeCopyPath, "\n");

    const noticeUpdatedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      recipeModuleDir: recipeCopyDir,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });
    assert.equal(buildCount, 2);
    assert.notEqual(noticeUpdatedKit.inputDigest, baselineKit.inputDigest);

    const targetConfigChangedKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      recipeModuleDir: recipeCopyDir,
      targetConfigOverride: {
        osxArch: "arm64",
        lipoArch: "arm64",
        duckdbPlatform: "osx_arm64_alt",
      },
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({ onBuild }),
    });
    assert.equal(buildCount, 3);
    assert.notEqual(
      targetConfigChangedKit.inputDigest,
      noticeUpdatedKit.inputDigest,
    );
  });

  it("rejects cacheOnly immediately on a cache miss without invoking buildRunner", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-cache-only-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("cache-only-bytes"),
      },
    });

    let buildCount = 0;
    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        cacheOnly: true,
        inputsOverride,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: _fakeInspectSymbols,
        inspectGeosCapi: _fakeInspectGeosCapi,
        buildRunner: _makeFakeBuildRunner({
          onBuild: () => {
            buildCount += 1;
          },
        }),
      }),
      /Cached kit not found/i,
    );
    assert.equal(buildCount, 0);
  });

  it("cleans up workDir and stagingDir when buildRunner fails", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-fail-cleanup-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("fail-cleanup-bytes"),
      },
    });

    let observedWorkDir = "";
    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        inputsOverride,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: _fakeInspectSymbols,
        inspectGeosCapi: _fakeInspectGeosCapi,
        buildRunner: async ({ workDir }) => {
          observedWorkDir = workDir;
          fs.mkdirSync(workDir, { recursive: true });
          fs.writeFileSync(path.join(workDir, "sentinel.tmp"), "residue");
          throw new Error("simulated build failure");
        },
      }),
      /simulated build failure/,
    );

    assert.ok(observedWorkDir.length > 0);
    assert.equal(fs.existsSync(observedWorkDir), false);

    const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
    const versionEntries = fs.existsSync(versionDir)
      ? fs.readdirSync(versionDir)
      : [];
    assert.deepEqual(versionEntries, []);
  });

  it("serializes overlapping same-key buildKit calls without leaving work or staging residue", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-concurrent-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("concurrent-build-bytes"),
      },
    });

    let buildCount = 0;
    const seenWorkDirs = [];
    const buildOptions = {
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({
        delayMs: 120,
        onBuild: ({ workDir }) => {
          buildCount += 1;
          seenWorkDirs.push(workDir);
          fs.mkdirSync(workDir, { recursive: true });
          fs.writeFileSync(path.join(workDir, "scratch.txt"), "active");
        },
      }),
    };

    const [kitA, kitB] = await Promise.all([
      buildKit(buildOptions),
      buildKit(buildOptions),
    ]);

    assert.equal(buildCount, 1);
    assert.equal(kitA.inputDigest, kitB.inputDigest);
    assert.equal(kitA.artifactDigest, kitB.artifactDigest);

    const workParent = path.join(
      cacheDir,
      "work",
      "aarch64-apple-darwin",
      "1.5.5",
    );
    const workEntries = fs.existsSync(workParent)
      ? fs.readdirSync(workParent)
      : [];
    assert.deepEqual(workEntries, []);

    const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
    const residualEntries = fs
      .readdirSync(versionDir)
      .filter(
        (name) => name.startsWith(".staging-") || name.startsWith(".lock-"),
      );
    assert.deepEqual(residualEntries, []);
  });

  it("recovers promptly from an aged empty owner.json lock across concurrent callers", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-aged-corrupt-lock-");
    const auxDir = _makeTempDir("duckdb-kit-aged-corrupt-aux-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
      fs.rmSync(auxDir, { recursive: true, force: true });
    });

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("aged-corrupt-owner-bytes"),
      },
    });
    const inputsFile = path.join(cacheDir, "inputs.json");
    fs.writeFileSync(inputsFile, JSON.stringify(inputsOverride, null, 2));

    const { inputDigest, versionDir, workParent } = await _prepareCacheMissKey({
      cacheDir,
      inputsOverride,
    });

    const templateDir = path.join(auxDir, "template");
    _makeFixtureKitDirectory({
      rootDir: templateDir,
      target: "aarch64-apple-darwin",
      inputDigest,
      inputs: inputsOverride,
    });

    const lockDir = path.join(versionDir, `.lock-${inputDigest}`);
    const ownerPath = path.join(lockDir, "owner.json");
    fs.mkdirSync(lockDir, { recursive: true });
    fs.writeFileSync(ownerPath, "", "utf8");
    const tenSecondsAgo = new Date(Date.now() - 10_000);
    fs.utimesSync(ownerPath, tenSecondsAgo, tenSecondsAgo);

    const buildLogPath = path.join(auxDir, "builds.log");
    const script = _makeChildBuildScript({
      cacheDir,
      inputsFile,
      templateDir,
      buildLogPath,
      delayMs: 40,
      concurrency: 2,
    });

    const result = await _runChildNodeScript(script, { timeoutMs: 10_000 });
    assert.equal(
      result.timedOut,
      false,
      `Aged empty owner.json lock recovery timed out; stderr: ${result.stderr}`,
    );
    assert.equal(
      result.exitCode,
      0,
      `Child process failed (${result.exitCode}): ${result.stderr}`,
    );

    const payload = JSON.parse(result.stdout);
    assert.ok(
      payload.elapsedMs < 2000,
      `Expected recovery well under 2000ms, got ${payload.elapsedMs}ms`,
    );
    assert.equal(payload.kits.length, 2);
    assert.equal(payload.kits[0].inputDigest, inputDigest);
    assert.equal(payload.kits[1].inputDigest, inputDigest);
    assert.equal(
      payload.kits[0].artifactDigest,
      payload.kits[1].artifactDigest,
    );

    const buildRuns = fs
      .readFileSync(buildLogPath, "utf8")
      .split(/\r?\n/)
      .filter(Boolean);
    assert.equal(buildRuns.length, 1);

    const residualVersionEntries = fs
      .readdirSync(versionDir)
      .filter(
        (name) =>
          name.startsWith(".lock-") ||
          name.startsWith(".lock-prep-") ||
          name.startsWith(".staging-"),
      );
    assert.deepEqual(residualVersionEntries, []);

    const residualWorkEntries = fs.existsSync(workParent)
      ? fs.readdirSync(workParent)
      : [];
    assert.deepEqual(residualWorkEntries, []);
  });

  it("preserves the winning lock when two child processes race to recover a dead-PID lock", async (t) => {
    const deadPid = _getDeadPid();
    const scenarios = [`owner-${deadPid}-dead.json`, "owner.json"];

    await scenarios.reduce(async (previous, ownerFileName) => {
      await previous;
      const cacheDir = _makeTempDir("duckdb-kit-dead-pid-race-");
      const auxDir = _makeTempDir("duckdb-kit-dead-pid-aux-");
      t.after(() => {
        fs.rmSync(cacheDir, { recursive: true, force: true });
        fs.rmSync(auxDir, { recursive: true, force: true });
      });

      const inputsOverride = _makeTestInputs(cacheDir, {
        duckdb: {
          version: "1.5.5",
          bytes: Buffer.from(`dead-pid-race-${ownerFileName}`),
        },
      });
      const inputsFile = path.join(cacheDir, "inputs.json");
      fs.writeFileSync(inputsFile, JSON.stringify(inputsOverride, null, 2));

      const { inputDigest, versionDir, workParent } =
        await _prepareCacheMissKey({
          cacheDir,
          inputsOverride,
        });

      const templateDir = path.join(auxDir, "template");
      _makeFixtureKitDirectory({
        rootDir: templateDir,
        target: "aarch64-apple-darwin",
        inputDigest,
        inputs: inputsOverride,
      });

      const lockDir = path.join(versionDir, `.lock-${inputDigest}`);
      fs.mkdirSync(lockDir, { recursive: true });
      fs.writeFileSync(
        path.join(lockDir, ownerFileName),
        `${JSON.stringify({ pid: deadPid, token: "dead", createdAt: Date.now() })}\n`,
        "utf8",
      );

      const barrierDir = path.join(auxDir, "barrier");
      fs.mkdirSync(barrierDir, { recursive: true });
      const readyA = path.join(barrierDir, "ready-a");
      const readyB = path.join(barrierDir, "ready-b");
      const goFile = path.join(barrierDir, "go");
      const buildLogPath = path.join(auxDir, "builds.log");

      const childPromiseA = _runChildNodeScript(
        _makeChildBuildScript({
          cacheDir,
          inputsFile,
          templateDir,
          buildLogPath,
          delayMs: 220,
          concurrency: 1,
          readyFile: readyA,
          goFile,
        }),
        { timeoutMs: 10_000 },
      );
      const childPromiseB = _runChildNodeScript(
        _makeChildBuildScript({
          cacheDir,
          inputsFile,
          templateDir,
          buildLogPath,
          delayMs: 220,
          concurrency: 1,
          readyFile: readyB,
          goFile,
        }),
        { timeoutMs: 10_000 },
      );

      await _waitForFiles([readyA, readyB], Date.now() + 8000);
      fs.writeFileSync(goFile, "go", "utf8");

      const [resultA, resultB] = await Promise.all([
        childPromiseA,
        childPromiseB,
      ]);

      assert.equal(
        resultA.timedOut,
        false,
        `Contender A timed out for ${ownerFileName}; stderr: ${resultA.stderr}`,
      );
      assert.equal(
        resultB.timedOut,
        false,
        `Contender B timed out for ${ownerFileName}; stderr: ${resultB.stderr}`,
      );
      assert.equal(
        resultA.exitCode,
        0,
        `Contender A failed for ${ownerFileName}: ${resultA.stderr}`,
      );
      assert.equal(
        resultB.exitCode,
        0,
        `Contender B failed for ${ownerFileName}: ${resultB.stderr}`,
      );

      const payloadA = JSON.parse(resultA.stdout);
      const payloadB = JSON.parse(resultB.stdout);
      assert.equal(payloadA.kits[0].inputDigest, inputDigest);
      assert.equal(payloadB.kits[0].inputDigest, inputDigest);
      assert.equal(
        payloadA.kits[0].artifactDigest,
        payloadB.kits[0].artifactDigest,
      );

      const buildRuns = fs
        .readFileSync(buildLogPath, "utf8")
        .split(/\r?\n/)
        .filter(Boolean);
      assert.equal(
        buildRuns.length,
        1,
        `Expected buildRunner to run once for ${ownerFileName}, ran ${buildRuns.length} times`,
      );
      const runnerEnteredMs = Number(buildRuns[0].split(":")[1]);
      assert.ok(
        runnerEnteredMs < 3000,
        `Expected dead-PID recovery to enter runner promptly for ${ownerFileName}, took ${runnerEnteredMs}ms`,
      );

      const residualVersionEntries = fs
        .readdirSync(versionDir)
        .filter(
          (name) =>
            name.startsWith(".lock-") ||
            name.startsWith(".lock-prep-") ||
            name.startsWith(".staging-"),
        );
      assert.deepEqual(residualVersionEntries, []);

      const residualWorkEntries = fs.existsSync(workParent)
        ? fs.readdirSync(workParent)
        : [];
      assert.deepEqual(residualWorkEntries, []);
    }, Promise.resolve());
  });

  it("removes prior same-key staging and work leftovers unless keepWorkDir is true", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-leftovers-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("leftover-cleanup-bytes"),
      },
    });

    const { inputDigest, versionDir, finalKitDir, workParent } =
      await _prepareCacheMissKey({
        cacheDir,
        inputsOverride,
      });

    const digestPrefix = inputDigest.slice(0, 12);
    const otherPrefix =
      digestPrefix === "0".repeat(12) ? "1".repeat(12) : "0".repeat(12);

    const leftoverStaging = path.join(
      versionDir,
      `.staging-${digestPrefix}-1-dead`,
    );
    const leftoverWork = path.join(workParent, `work-${digestPrefix}-1-dead`);
    const otherStaging = path.join(
      versionDir,
      `.staging-${otherPrefix}-2-other`,
    );
    const otherWork = path.join(workParent, `work-${otherPrefix}-2-other`);

    const seedDir = (dirPath, fileName) => {
      fs.mkdirSync(dirPath, { recursive: true });
      fs.writeFileSync(path.join(dirPath, fileName), "leftover", "utf8");
    };

    seedDir(leftoverStaging, "partial.tmp");
    seedDir(leftoverWork, "partial.o");
    seedDir(otherStaging, "keep.tmp");
    seedDir(otherWork, "keep.o");

    await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      keepWorkDir: false,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectArchs: _fakeInspectArchs,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({
        onBuild: ({ workDir }) => {
          fs.mkdirSync(workDir, { recursive: true });
          fs.writeFileSync(path.join(workDir, "active.tmp"), "active", "utf8");
        },
      }),
    });

    assert.equal(fs.existsSync(leftoverStaging), false);
    assert.equal(fs.existsSync(leftoverWork), false);
    assert.equal(fs.existsSync(otherStaging), true);
    assert.equal(fs.existsSync(otherWork), true);

    const residualLocksA = fs
      .readdirSync(versionDir)
      .filter((name) => name.startsWith(".lock-"));
    assert.deepEqual(residualLocksA, []);

    fs.rmSync(finalKitDir, { recursive: true, force: true });
    seedDir(leftoverStaging, "partial.tmp");
    seedDir(leftoverWork, "partial.o");

    let keptRunWorkDir = "";
    await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      keepWorkDir: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectArchs: _fakeInspectArchs,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({
        onBuild: ({ workDir }) => {
          keptRunWorkDir = workDir;
          fs.mkdirSync(workDir, { recursive: true });
          fs.writeFileSync(path.join(workDir, "kept.tmp"), "kept", "utf8");
        },
      }),
    });

    assert.equal(fs.existsSync(leftoverStaging), true);
    assert.equal(fs.existsSync(leftoverWork), true);
    assert.ok(keptRunWorkDir.length > 0);
    assert.equal(fs.existsSync(keptRunWorkDir), true);

    const residualLocksB = fs
      .readdirSync(versionDir)
      .filter((name) => name.startsWith(".lock-"));
    assert.deepEqual(residualLocksB, []);
  });

  it("removes workDir before publishing finalKitDir when keepWorkDir is false and preserves it when true", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-prepublish-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = _makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("prepublish-cleanup-bytes"),
      },
    });

    const { finalKitDir } = await _prepareCacheMissKey({
      cacheDir,
      inputsOverride,
    });

    let capturedWorkDir = "";
    let sawPostPublishValidation = false;

    await assert.rejects(
      () =>
        buildKit({
          target: "aarch64-apple-darwin",
          cacheDir,
          offline: true,
          keepWorkDir: false,
          inputsOverride,
          toolchainOverride: FAKE_TOOLCHAIN,
          inspectArchs: _fakeInspectArchs,
          inspectSymbols: (archivePath) => {
            if (archivePath.startsWith(finalKitDir)) {
              sawPostPublishValidation = true;
              assert.ok(capturedWorkDir.length > 0);
              assert.equal(
                fs.existsSync(capturedWorkDir),
                false,
                "workDir must be deleted before finalKitDir is published",
              );
              throw new Error("simulated crash during post-publish validation");
            }
            return _fakeInspectSymbols(archivePath);
          },
          inspectGeosCapi: _fakeInspectGeosCapi,
          buildRunner: _makeFakeBuildRunner({
            onBuild: ({ workDir }) => {
              capturedWorkDir = workDir;
              fs.mkdirSync(workDir, { recursive: true });
              fs.writeFileSync(
                path.join(workDir, "build.tmp"),
                "temp-work",
                "utf8",
              );
            },
          }),
        }),
      /simulated crash during post-publish validation/,
    );

    assert.equal(sawPostPublishValidation, true);
    assert.equal(fs.existsSync(finalKitDir), true);
    assert.equal(fs.existsSync(capturedWorkDir), false);

    const warmKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      keepWorkDir: false,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectArchs: _fakeInspectArchs,
      inspectSymbols: _fakeInspectSymbols,
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: () => {
        throw new Error("warm cache hit must not invoke buildRunner");
      },
    });
    assert.equal(
      warmKit.library,
      path.join(finalKitDir, "lib", "libduckdb_static.a"),
    );
    assert.equal(fs.existsSync(capturedWorkDir), false);

    fs.rmSync(finalKitDir, { recursive: true, force: true });
    let keptWorkDir = "";
    let keptWorkDirExistedAtPostPublish = false;

    await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      keepWorkDir: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectArchs: _fakeInspectArchs,
      inspectSymbols: (archivePath) => {
        if (archivePath.startsWith(finalKitDir)) {
          keptWorkDirExistedAtPostPublish = fs.existsSync(keptWorkDir);
        }
        return _fakeInspectSymbols(archivePath);
      },
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner({
        onBuild: ({ workDir }) => {
          keptWorkDir = workDir;
          fs.mkdirSync(workDir, { recursive: true });
          fs.writeFileSync(path.join(workDir, "kept.tmp"), "kept", "utf8");
        },
      }),
    });

    assert.equal(keptWorkDirExistedAtPostPublish, true);
    assert.equal(fs.existsSync(keptWorkDir), true);
  });

  it("rejects damaged cached kit when a published archive is modified", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-damaged-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
      inspectGeosCapi: _fakeInspectGeosCapi,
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
        inspectGeosCapi: _fakeInspectGeosCapi,
        buildRunner: _makeFakeBuildRunner(),
      }),
      /digest/i,
    );
  });

  it("rejects cached kit whose manifest points to another directory", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-wrong-dir-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner(),
    });

    const decoyDir = path.join(cacheDir, "decoy-kit");
    const decoyKit = _makeFixtureKitDirectory({
      rootDir: decoyDir,
      inputDigest: publishedKit.inputDigest,
      inputs: inputsOverride,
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
        inspectGeosCapi: _fakeInspectGeosCapi,
        buildRunner: _makeFakeBuildRunner(),
      }),
      /kit directory|inside/i,
    );
  });

  it("does not publish cache directory when staged build fails validation", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-atomic-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
        inspectGeosCapi: _fakeInspectGeosCapi,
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
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
        inspectGeosCapi: _fakeInspectGeosCapi,
        buildRunner: _makeFakeBuildRunner(),
      }),
      /commit|ref/i,
    );
  });

  it("completes warm cache lookup when ninja is absent from PATH", async (t) => {
    const cacheDir = _makeTempDir("duckdb-kit-no-ninja-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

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
      inspectGeosCapi: _fakeInspectGeosCapi,
      buildRunner: _makeFakeBuildRunner(),
    });

    const probeScript = `
      import { buildKit } from ${JSON.stringify(path.join(MODULE_DIR, "build.mjs"))};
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
    const inputsPath = path.join(MODULE_DIR, "inputs.json");
    const extensionsCmakePath = path.join(MODULE_DIR, "extensions.cmake");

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

  it("maps compiled third-party archive members in a cached kit to staged non-empty notices", async (t) => {
    const target =
      process.arch === "arm64" ? "aarch64-apple-darwin" : "x86_64-apple-darwin";
    let kit;
    try {
      kit = await buildKit({
        target,
        cacheDir: DEFAULT_CACHE_DIR,
        offline: true,
        cacheOnly: true,
      });
    } catch (error) {
      if (/Cached kit not found/i.test(error?.message ?? "")) {
        t.skip("Cached kit for current inputDigest is not built yet");
        return;
      }
      throw error;
    }

    const archivePaths = [
      kit.library,
      ...kit.linkFlags.filter((flag) => flag.endsWith(".a")),
    ];
    const archiveByName = new Map(
      archivePaths.map((archivePath) => [
        path.basename(archivePath),
        archivePath,
      ]),
    );
    const licenseByName = new Map(
      kit.licenses.map((entry) => [entry.name, entry]),
    );

    const memberMappings = [
      { archive: "libgdal.a", member: "tif_open.c.o", notice: "gdal/libtiff" },
      {
        archive: "libgdal.a",
        member: "geo_new.c.o",
        notice: "gdal/libgeotiff",
      },
      {
        archive: "libgdal.a",
        member: "json_object.c.o",
        notice: "gdal/json-c",
      },
      {
        archive: "libgdal.a",
        member: "ogrpmtilesdriver.cpp.o",
        notice: "gdal/pmtiles",
      },
      {
        archive: "libgdal.a",
        member: "opencad.cpp.o",
        notice: "gdal/libopencad",
      },
      {
        archive: "libgdal.a",
        member: "mitab_feature.cpp.o",
        notice: "gdal/mitab",
      },
      {
        archive: "libgdal.a",
        member: "cpl_sha256.cpp.o",
        notice: "gdal/cpl-sha256",
      },
      {
        archive: "libgdal.a",
        member: "shpopen_wrapper.c.o",
        notice: "gdal/shapelib",
      },
      {
        archive: "libgdal.a",
        member: "jcapimin12.c.o",
        notice: "gdal/libjpeg12",
      },
      { archive: "libgdal.a", member: "avc_bin.cpp.o", notice: "gdal/avce00" },
      {
        archive: "libgdal.a",
        member: "cpl_recode_stub.cpp.o",
        notice: "gdal/cpl-recode",
      },
      {
        archive: "libgdal.a",
        member: "cpl_strtod.cpp.o",
        notice: "gdal/fast_float",
      },
      {
        archive: "libproj.a",
        member: "geodesic.c.o",
        notice: "proj/geodesic",
      },
      {
        archive: "libproj.a",
        member: "patterson.cpp.o",
        notice: "proj/patterson",
      },
      {
        archive: "libproj.a",
        member: "grids.cpp.o",
        notice: "proj/lrucache11",
      },
      {
        archive: "libgeos.a",
        member: "GeoJSONReader.cpp.o",
        notice: "geos/nlohmann-json",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_storage_compression_alp.cpp.o",
        notice: "duckdb/alp",
      },
      {
        archive: "libgdal.a",
        member: "tif_lzw.c.o",
        notice: "gdal/libtiff",
        phrase: "duplicated in all such forms",
      },
      {
        archive: "libgdal.a",
        member: "tif_pixarlog.c.o",
        notice: "gdal/libtiff",
        phrase: "Pixar",
      },
      {
        archive: "libgdal.a",
        member: "tif_luv.c.o",
        notice: "gdal/libtiff",
        phrase: "Greg Ward Larson",
      },
      {
        archive: "libgdal.a",
        member: "tif_fax3.c.o",
        notice: "gdal/libtiff",
        phrase: "Frank D. Cringle",
      },
      {
        archive: "libgdal.a",
        member: "tif_hash_set.c.o",
        notice: "gdal/libtiff",
        phrase: "Even Rouault",
      },
      {
        archive: "libgdal.a",
        member: "mitab_miffile.cpp.o",
        notice: "gdal/mitab",
        phrase: "Stephane Villeneuve",
      },
      {
        archive: "libgdal.a",
        member: "swq.cpp.o",
        notice: "gdal/embedded-code",
        phrase: "name of 3i",
      },
      {
        archive: "libgdal.a",
        member: "wrapper.cpp.o",
        notice: "gdal/embedded-code",
        phrase: "Joshua J Baker",
      },
      {
        archive: "libduckdb_static.a",
        member: "src_backend_parser_scan.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "PostgreSQL Global Development Group",
      },
      {
        archive: "libduckdb_static.a",
        member: "sds.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Salvatore Sanfilippo",
      },
      {
        archive: "libduckdb_static.a",
        member: "rune.cc.o",
        notice: "duckdb/embedded-code",
        phrase: "Lucent Technologies",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_func_window.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "salesforce.com, inc.",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_common.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Martin Ankerl",
      },
      {
        archive: "libduckdb_static.a",
        member: "divsufsort.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Yuta Mori",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_adbc_nanoarrow.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Apache Software Foundation",
      },
    ];

    const membersByArchive = new Map();
    const getMembers = (archiveName) => {
      if (!membersByArchive.has(archiveName)) {
        const archivePath = archiveByName.get(archiveName);
        assert.ok(archivePath, `Missing archive in kit: ${archiveName}`);
        const raw = execFileSync("ar", ["-t", archivePath], {
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024,
        });
        membersByArchive.set(
          archiveName,
          new Set(raw.split(/\r?\n/).map((line) => line.trim())),
        );
      }
      return membersByArchive.get(archiveName);
    };

    memberMappings.forEach(({ archive, member, notice, phrase }) => {
      assert.ok(
        getMembers(archive).has(member),
        `Expected compiled member '${member}' in ${archive}`,
      );
      const staged = licenseByName.get(notice);
      assert.ok(staged, `Missing staged notice '${notice}' in kit.licenses`);
      assert.ok(
        fs.existsSync(staged.path),
        `Staged notice file missing on disk: ${staged.path}`,
      );
      assert.ok(
        fs.statSync(staged.path).size > 0,
        `Staged notice file must not be empty: ${staged.path}`,
      );
      if (phrase) {
        assert.ok(
          fs.readFileSync(staged.path, "utf8").includes(phrase),
          `Expected phrase '${phrase}' in staged notice '${notice}'`,
        );
      }
    });

    const dropboxNotice = licenseByName.get("proj/dropbox-nn");
    assert.ok(dropboxNotice, "Missing staged notice 'proj/dropbox-nn'");
    assert.ok(fs.existsSync(dropboxNotice.path));
    assert.ok(fs.statSync(dropboxNotice.path).size > 0);
  });

  it("redacts spaced /Volumes paths in build.mjs CLI errors", () => {
    const buildCliPath = path.join(MODULE_DIR, "build.mjs");
    const spacedCacheDir = "/Volumes/Private Drive/Client Alpha";

    [
      [
        "--target",
        "aarch64-apple-darwin",
        "--cache-dir",
        spacedCacheDir,
        "--cache-only",
      ],
      [
        "--target",
        "aarch64-apple-darwin",
        "--cache-dir",
        spacedCacheDir,
        "--offline",
      ],
    ].forEach((cliArgs) => {
      const run = spawnSync(process.execPath, [buildCliPath, ...cliArgs], {
        encoding: "utf8",
      });
      assert.notEqual(run.status, 0);
      const combined = `${run.stdout}\n${run.stderr}`;
      assert.equal(combined.includes("Private Drive"), false);
      assert.equal(combined.includes("Client Alpha"), false);
      assert.equal(combined.includes("/Volumes/"), false);
      assert.equal(combined.includes(os.homedir()), false);
    });
  });
});

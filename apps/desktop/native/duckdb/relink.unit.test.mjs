/**
 * Fast fixture unit tests for LGPL GEOS source rebuild safety, flag parity,
 * base-kit validation in relink and relink.mjs --kit, and artifact-backed
 * clean-build repeatability comparisons.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  getExpectedLicenseEntriesFromInputs,
  KIT_STATIC_ARCHIVES,
  makeBuildEnvFromHost,
  makeExpectedLinkFlagsFromKitRoot,
  makeGeosCmakeArgs,
} from "./recipeHelpers.mjs";
import {
  buildGeosFromSource,
  compareCleanBuilds,
  getArtifactInventoryFromKit,
  relink,
  runRelinkCli,
} from "./relink.mjs";
import { getTargetConfigFromTarget } from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const RELINK_CLI_PATH = path.join(MODULE_DIR, "relink.mjs");
const DEFAULT_INPUTS = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "inputs.json"), "utf8"),
);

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

const EMBEDDED_ARCHIVE_STRINGS = {
  "libduckdb_static.a": ["v1.4.0", "v1.5.5"],
  "libexpat.a": ["expat_2.7.3"],
  "libz.a": ["deflate 1.3.1 Copyright"],
  "libgdal.a": ["3.8.5"],
  "libproj.a": ["Rel. 9.1.1, December 1st, 2022"],
  "libgeos_c.a": ["3.14.2dev-CAPI-1.20.5"],
  "libsqlite3.a": [
    "2025-02-18 13:38:58 873d4e274b4988d260ba8354a9718324a1c26187a4ab4c1cc0227c03d0f10e70",
  ],
};

function _sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function _sha512(content) {
  return crypto.createHash("sha512").update(content).digest("hex");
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

function _computeArtifactDigest(kitDir) {
  const hash = crypto.createHash("sha256");
  _walkFilesRelative(kitDir).forEach((relativePath) => {
    const fileBytes = fs.readFileSync(path.join(kitDir, relativePath));
    hash.update(
      `${relativePath}\0${fileBytes.length}\0${_sha256(fileBytes)}\n`,
    );
  });
  return hash.digest("hex");
}

function _compileObjectFile(workDir, name, cSource, arch = "arm64") {
  const srcPath = path.join(workDir, `${name}.c`);
  const objPath = path.join(workDir, `${name}.o`);
  fs.writeFileSync(srcPath, cSource, "utf8");
  const cc = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();
  execFileSync(cc, [
    "-c",
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdk,
    srcPath,
    "-o",
    objPath,
  ]);
  return objPath;
}

function _createRealArchiveKit(rootDir, scratchDir, options = {}) {
  const {
    target = "aarch64-apple-darwin",
    geosDeclaredVersion,
    includeRelinkSymbols = false,
  } = options;
  const arch = target === "aarch64-apple-darwin" ? "arm64" : "x86_64";

  const includeDir = path.join(rootDir, "include");
  const libDir = path.join(rootDir, "lib");
  const projData = path.join(rootDir, "share", "proj");
  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projData, { recursive: true });

  fs.writeFileSync(path.join(includeDir, "duckdb.h"), "/* h */\n");
  fs.writeFileSync(path.join(includeDir, "duckdb.hpp"), "/* hpp */\n");
  fs.writeFileSync(path.join(projData, "proj.db"), "SQLite format 3\0");

  const objScratch = path.join(scratchDir, `objs-${path.basename(rootDir)}`);
  fs.mkdirSync(objScratch, { recursive: true });

  KIT_STATIC_ARCHIVES.forEach((archiveName, index) => {
    const archivePath = path.join(libDir, archiveName);
    const embeddedStrings = EMBEDDED_ARCHIVE_STRINGS[archiveName] ?? [
      archiveName,
    ];
    const stringFuncs = embeddedStrings
      .map(
        (str, strIdx) =>
          `const char *ver_${index}_${strIdx}(void) { return ${JSON.stringify(str)}; }`,
      )
      .join("\n");
    const baseStem = archiveName.replace(/\.a$/, "");
    const extraSymbol =
      archiveName === "libduckdb_generated_extension_loader.a"
        ? [
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_22CoreFunctionsExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_16ParquetExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_13JsonExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_12IcuExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_16SpatialExtensionEEEvv(void) {}",
          ].join("\n")
        : "";
    const relinkSymbolMap = {
      "libduckdb_static.a":
        "void duckdb_open(void) {}\nvoid duckdb_query(void) {}\n",
      "libspatial_extension.a": "void spatial_duckdb_cpp_init(void) {}\n",
      "libgdal.a": "void GDALAllRegister(void) {}\n",
      "libgeos.a": "void _ZN4geos4geom8GeometryC2Ev(void) {}\n",
      "libgeos_c.a": [
        "extern void _ZN4geos4geom8GeometryC2Ev(void);",
        'const char *GEOSversion(void) { _ZN4geos4geom8GeometryC2Ev(); return "3.14.2dev-CAPI-1.20.5"; }',
        "void *GEOS_init_r(void) { return 0; }",
        "void *GEOSBuffer_r(void) { return 0; }",
        "int GEOSIntersects_r(void) { return 0; }",
      ].join("\n"),
    };
    const relinkExtra = includeRelinkSymbols
      ? (relinkSymbolMap[archiveName] ?? "")
      : "";
    const obj1 = _compileObjectFile(
      objScratch,
      `${baseStem}_a`,
      `${stringFuncs}\n${extraSymbol}\n${relinkExtra}\n`,
      arch,
    );
    const objs = [obj1];
    if (archiveName === "libgdal.a") {
      const obj2 = _compileObjectFile(
        objScratch,
        `${baseStem}_b`,
        "int gdal_extra_member(void) { return 1; }\n",
        arch,
      );
      objs.push(obj2);
    }
    execFileSync("ar", ["rcs", archivePath, ...objs]);
  });

  const expectedLicenses = getExpectedLicenseEntriesFromInputs(DEFAULT_INPUTS);
  const licenses = expectedLicenses.map((entry) => {
    const dest = path.join(rootDir, entry.relativePath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, `${entry.name} notice\n`, "utf8");
    const version =
      entry.name === "geos" && geosDeclaredVersion
        ? geosDeclaredVersion
        : entry.version;
    return {
      name: entry.name,
      version,
      license: entry.license,
      path: dest,
    };
  });

  const artifactDigest = _computeArtifactDigest(rootDir);
  const kit = {
    version: "1.5.5",
    target,
    inputDigest: "b".repeat(64),
    artifactDigest,
    includeDir,
    library: path.join(libDir, KIT_STATIC_ARCHIVES[0]),
    linkFlags: makeExpectedLinkFlagsFromKitRoot(rootDir),
    extensions: ["core_functions", "icu", "json", "parquet", "spatial"],
    projData,
    licenses,
    sdk: {
      deploymentTarget: "15.0",
      macosSdkVersion: "26.4",
      compilerVersion: "Apple clang version 21.0.0 (test)",
    },
  };

  fs.writeFileSync(
    path.join(rootDir, "kit.json"),
    `${JSON.stringify(kit, null, 2)}\n`,
    "utf8",
  );
  return kit;
}

function _makeFakeGeosTarballAndInputs(tmpDir) {
  const srcTree = path.join(tmpDir, "fake-geos-src", "geos-3.14.2dev");
  fs.mkdirSync(srcTree, { recursive: true });
  fs.writeFileSync(
    path.join(srcTree, "Version.txt"),
    "GEOS_VERSION_MAJOR=3\nGEOS_VERSION_MINOR=14\nGEOS_VERSION_PATCH=2\nGEOS_PATCH_WORD=dev\n",
    "utf8",
  );
  const tarPath = path.join(tmpDir, "geos-fake.tar.gz");
  execFileSync("tar", [
    "-czf",
    tarPath,
    "-C",
    path.join(tmpDir, "fake-geos-src"),
    "geos-3.14.2dev",
  ]);
  const tarBytes = fs.readFileSync(tarPath);
  const inputsOverride = {
    duckdbVersion: "1.5.5",
    deploymentTarget: "15.0",
    sources: [
      {
        name: "geos",
        version: "3.14.2dev",
        capiVersion: "3.14.2dev-CAPI-1.20.5",
        filename: "geos-fake.tar.gz",
        sha256: _sha256(tarBytes),
        sha512: _sha512(tarBytes),
      },
    ],
  };
  return { tarPath, inputsOverride };
}

describe("relink safety guards, flag parity, validation, and artifact-backed clean-build comparison", () => {
  it("rejects non-empty outputDir in buildGeosFromSource without modifying existing files", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-geos-guard-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const { tarPath, inputsOverride } = _makeFakeGeosTarballAndInputs(tmp);
    const occupiedDir = path.join(tmp, "occupied-output");
    fs.mkdirSync(occupiedDir, { recursive: true });

    const sentinelPath = path.join(occupiedDir, "important-user-file.txt");
    const existingGeosPath = path.join(occupiedDir, "libgeos_c.a");
    const sentinelBytes = Buffer.from("do-not-delete-me-12345\n", "utf8");
    const existingGeosBytes = Buffer.from(
      "existing-working-geos-archive",
      "utf8",
    );
    fs.writeFileSync(sentinelPath, sentinelBytes);
    fs.writeFileSync(existingGeosPath, existingGeosBytes);

    await assert.rejects(
      buildGeosFromSource({
        target: "aarch64-apple-darwin",
        outputDir: occupiedDir,
        sourceArchivePath: tarPath,
        inputsOverride,
      }),
      /empty or absent/i,
    );

    assert.deepEqual(fs.readFileSync(sentinelPath), sentinelBytes);
    assert.deepEqual(fs.readFileSync(existingGeosPath), existingGeosBytes);
  });

  it("leaves neither outputDir nor sibling scratch residue when cmake configure fails", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-geos-fail-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const { tarPath, inputsOverride } = _makeFakeGeosTarballAndInputs(tmp);
    const destParent = path.join(tmp, "dest-parent");
    fs.mkdirSync(destParent, { recursive: true });
    const outputDir = path.join(destParent, "fresh-geos-out");

    const fakeToolchain = {
      compilerVersion: "Apple clang version 21.0.0",
      macosSdkVersion: "26.4",
      macosSdkPath: "/sdk",
      ccPath: "/usr/bin/clang",
      cxxPath: "/usr/bin/clang++",
      deploymentTarget: "15.0",
    };

    const failingRunner = async (command, args) => {
      if (command === "tar") {
        execFileSync("tar", args);
        return { stdout: "", stderr: "" };
      }
      if (command === "cmake") {
        throw new Error("simulated cmake configure error");
      }
      return { stdout: "", stderr: "" };
    };

    await assert.rejects(
      buildGeosFromSource({
        target: "aarch64-apple-darwin",
        outputDir,
        sourceArchivePath: tarPath,
        inputsOverride,
        toolchainOverride: fakeToolchain,
        ninjaPathOverride: "/usr/local/bin/ninja",
        commandRunner: failingRunner,
      }),
      /simulated cmake configure error/,
    );

    assert.equal(fs.existsSync(outputDir), false);
    const remainingEntries = fs.readdirSync(destParent);
    assert.deepEqual(remainingEntries, []);
  });

  it("passes canonical makeGeosCmakeArgs and sanitized build env in buildGeosFromSource", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-geos-flags-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const { tarPath, inputsOverride } = _makeFakeGeosTarballAndInputs(tmp);
    const outputDir = path.join(tmp, "geos-flag-check");

    const fakeToolchain = {
      compilerVersion: "Apple clang version 21.0.0",
      macosSdkVersion: "26.4",
      macosSdkPath: "/sdk",
      ccPath: "/usr/bin/clang",
      cxxPath: "/usr/bin/clang++",
      deploymentTarget: "15.0",
    };

    const captured = { cmakeArgs: null, env: null };
    const previousCxxFlags = process.env.CXXFLAGS;
    process.env.CXXFLAGS = "-DPOISON_AMBIENT_FLAG";
    t.after(() => {
      if (previousCxxFlags === undefined) {
        delete process.env.CXXFLAGS;
      } else {
        process.env.CXXFLAGS = previousCxxFlags;
      }
    });

    const captureRunner = async (command, args, options) => {
      if (command === "tar") {
        execFileSync("tar", args);
        return { stdout: "", stderr: "" };
      }
      if (command === "cmake") {
        captured.cmakeArgs = args;
        captured.env = options?.env;
        throw new Error("stop-after-capture");
      }
      return { stdout: "", stderr: "" };
    };

    await assert.rejects(
      buildGeosFromSource({
        target: "aarch64-apple-darwin",
        outputDir,
        sourceArchivePath: tarPath,
        inputsOverride,
        toolchainOverride: fakeToolchain,
        ninjaPathOverride: "/usr/local/bin/ninja",
        commandRunner: captureRunner,
      }),
      /stop-after-capture/,
    );

    assert.ok(Array.isArray(captured.cmakeArgs));
    const sourceDir = captured.cmakeArgs[captured.cmakeArgs.indexOf("-S") + 1];
    const buildDir = captured.cmakeArgs[captured.cmakeArgs.indexOf("-B") + 1];
    const installArg = captured.cmakeArgs.find((arg) =>
      arg.startsWith("-DCMAKE_INSTALL_PREFIX="),
    );
    const installPrefix = installArg.slice("-DCMAKE_INSTALL_PREFIX=".length);
    const scratchDir = path.dirname(buildDir);

    const expectedArgs = makeGeosCmakeArgs({
      sourceDir,
      buildDir,
      targetConfig: getTargetConfigFromTarget("aarch64-apple-darwin"),
      toolchain: fakeToolchain,
      installPrefix,
      ninjaPath: "/usr/local/bin/ninja",
      workDir: scratchDir,
    });
    assert.deepEqual(captured.cmakeArgs, expectedArgs);

    const expectedEnv = makeBuildEnvFromHost(installPrefix, "15.0");
    assert.deepEqual(captured.env, expectedEnv);
    assert.equal(captured.env.CXXFLAGS, undefined);
  });

  it("rejects tampered base kits in relink() and conflicting target in relink.mjs --kit before compiling", async (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-relink-privacy-xyz-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kitDir = path.join(tmp, "arm-kit");
    const kit = _createRealArchiveKit(kitDir, tmp, {
      target: "aarch64-apple-darwin",
    });

    const tamperedKit = {
      ...kit,
      artifactDigest: "0".repeat(64),
    };
    await assert.rejects(
      relink(tamperedKit, path.dirname(kit.library), {
        validateOptions: {
          inspectSymbols: (archivePath) =>
            VALID_TEST_SYMBOLS[path.basename(archivePath)] ?? [],
          inspectGeosCapi: () => "3.14.2dev-CAPI-1.20.5",
        },
      }),
      /digest/i,
    );

    const kitPath = path.join(kitDir, "kit.json");
    const targetMismatchRun = spawnSync(
      process.execPath,
      [
        RELINK_CLI_PATH,
        "--kit",
        kitPath,
        "--target",
        "x86_64-apple-darwin",
        "--geos",
        path.dirname(kit.library),
      ],
      { encoding: "utf8" },
    );
    assert.notEqual(targetMismatchRun.status, 0);
    assert.match(targetMismatchRun.stderr, /target/i);
    assert.equal(
      targetMismatchRun.stderr.includes("sentinel-relink-privacy-xyz"),
      false,
    );
    assert.equal(targetMismatchRun.stderr.includes(os.homedir()), false);

    fs.writeFileSync(kitPath, `${JSON.stringify(tamperedKit, null, 2)}\n`);
    const tamperedCliRun = spawnSync(
      process.execPath,
      [RELINK_CLI_PATH, "--kit", kitPath, "--geos", path.dirname(kit.library)],
      { encoding: "utf8" },
    );
    assert.notEqual(tamperedCliRun.status, 0);
    assert.match(tamperedCliRun.stderr, /digest/i);
    assert.equal(
      tamperedCliRun.stderr.includes("sentinel-relink-privacy-xyz"),
      false,
    );
    assert.equal(tamperedCliRun.stderr.includes(os.homedir()), false);
  });

  it("inspects ar -t members and embedded versions in compareCleanBuilds and rejects stale GEOS labels", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-compare-unit-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kitA = _createRealArchiveKit(path.join(tmp, "kit-a"), tmp);
    const kitB = _createRealArchiveKit(path.join(tmp, "kit-b"), tmp);

    const inventory = getArtifactInventoryFromKit(kitA);
    assert.equal(inventory.length, 14);
    const duckdbEntry = inventory.find(
      (entry) => entry.name === "libduckdb_static.a",
    );
    assert.equal(duckdbEntry.version, "1.5.5");
    const geosEntry = inventory.find((entry) => entry.name === "libgeos_c.a");
    assert.equal(geosEntry.version, "3.14.2dev-CAPI-1.20.5");

    const matching = compareCleanBuilds(kitA, kitB);
    assert.equal(matching.matches, true);
    assert.deepEqual(matching.differences, []);

    // Both kits sharing a stale declared GEOS version (3.14.1 vs embedded
    // 3.14.2dev-CAPI-1.20.5) must still fail comparison.
    const staleKitA = {
      ...kitA,
      licenses: kitA.licenses.map((entry) =>
        entry.name === "geos" ? { ...entry, version: "3.14.1" } : entry,
      ),
    };
    const staleKitB = {
      ...kitB,
      licenses: kitB.licenses.map((entry) =>
        entry.name === "geos" ? { ...entry, version: "3.14.1" } : entry,
      ),
    };
    const staleComparison = compareCleanBuilds(staleKitA, staleKitB);
    assert.equal(staleComparison.matches, false);
    assert.ok(staleComparison.differences.some((entry) => /geos/i.test(entry)));

    // Deleting one object member from libgdal.a in kitB must fail comparison.
    const gdalBPath = kitB.linkFlags.find(
      (flag) => path.basename(flag) === "libgdal.a",
    );
    execFileSync("ar", ["-d", gdalBPath, "libgdal_b.o"]);

    const memberMismatch = compareCleanBuilds(kitA, kitB);
    assert.equal(memberMismatch.matches, false);
    assert.ok(
      memberMismatch.differences.some((entry) => /libgdal\.a/i.test(entry)),
    );
  });

  it("redacts spaced /Volumes paths in relink.mjs CLI errors", () => {
    const missingKitPath = "/Volumes/Private Drive/Client Alpha/kit.json";
    const missingGeosPath = "/Volumes/Private Drive/Client Alpha/geos";
    const run = spawnSync(
      process.execPath,
      [RELINK_CLI_PATH, "--kit", missingKitPath, "--geos", missingGeosPath],
      { encoding: "utf8" },
    );

    assert.notEqual(run.status, 0);
    const combined = `${run.stdout}\n${run.stderr}`;
    assert.equal(combined.includes("Private Drive"), false);
    assert.equal(combined.includes("Client Alpha"), false);
    assert.equal(combined.includes("/Volumes/"), false);
    assert.equal(combined.includes(os.homedir()), false);
  });

  it("omits raw binaryPath from relink.mjs CLI stdout while programmatic relink() returns exact outputPath", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-relink-out-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kitDir = path.join(tmp, "kit");
    const kit = _createRealArchiveKit(kitDir, tmp, {
      target: "aarch64-apple-darwin",
      includeRelinkSymbols: true,
    });
    const stubProbe = path.join(tmp, "stub_probe.cpp");
    fs.writeFileSync(stubProbe, "int main() { return 0; }\n", "utf8");
    const outBinary = path.join(tmp, "out", "relinked-probe");

    const rebuiltPath = await relink(kit, path.dirname(kit.library), {
      outputPath: outBinary,
      probeSourcePath: stubProbe,
      verifyOffline: false,
    });
    assert.equal(rebuiltPath, path.resolve(outBinary));
    assert.equal(fs.existsSync(rebuiltPath), true);

    let capturedStdout = "";
    await runRelinkCli(
      [
        "--kit",
        "/Volumes/Private Drive/Client Alpha/kit.json",
        "--geos",
        "/Volumes/Private Drive/Client Alpha/geos",
        "--out",
        "/Volumes/Private Drive/Client Alpha/out/relinked-probe",
        "--no-verify",
      ],
      {
        loadKitFn: () => kit,
        relinkFn: async () =>
          "/Volumes/Private Drive/Client Alpha/out/relinked-probe",
        inspectFn: async () => ({
          schemaVersion: 1,
          target: "aarch64-apple-darwin",
          geosDigest: "c".repeat(64),
          geosVersion: "3.14.2dev-CAPI-1.20.5",
        }),
        writeStdout: (chunk) => {
          capturedStdout += chunk;
        },
      },
    );

    const parsed = JSON.parse(capturedStdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.binaryPath, undefined);
    assert.equal(parsed.outputName, "relinked-probe");
    assert.equal(parsed.outputSpecified, true);
    assert.equal(parsed.provenance.geosVersion, "3.14.2dev-CAPI-1.20.5");
    assert.equal(capturedStdout.includes("Private Drive"), false);
    assert.equal(capturedStdout.includes("Client Alpha"), false);
    assert.equal(capturedStdout.includes("/Volumes/"), false);
    assert.equal(capturedStdout.includes(os.homedir()), false);

    const injectedProvenance = {
      schemaVersion: 1,
      target: "aarch64-apple-darwin",
      arch: "arm64",
      geosDigest: "c".repeat(64),
      geosVersion: "3.14.2dev-CAPI-1.20.5",
      archives: [
        {
          name: "libgeos.a",
          sha256: "a".repeat(64),
          bytes: 10,
          replaced: true,
        },
        {
          name: "libgeos_c.a",
          sha256: "b".repeat(64),
          bytes: 20,
          replaced: true,
        },
      ],
      kitInputDigest: `dfa5714e${"0".repeat(56)}`,
      extensions: ["core_functions", "icu", "json", "parquet", "spatial"],
    };

    const relativeCases = [
      {
        argv: [
          "--kit",
          "kit.json",
          "--geos",
          ".",
          "--out",
          "probe",
          "--no-verify",
        ],
        rebuiltPath: path.resolve("probe"),
        expectedOutputName: "probe",
      },
      {
        argv: [
          "--kit",
          "kit.json",
          "--geos",
          "lib",
          "--out",
          "probe",
          "--no-verify",
        ],
        rebuiltPath: path.resolve("probe"),
        expectedOutputName: "probe",
      },
      {
        argv: [
          "--kit",
          "kit.json",
          "--geos",
          "geos",
          "--out",
          "a",
          "--no-verify",
        ],
        rebuiltPath: path.resolve("a"),
        expectedOutputName: "a",
      },
    ];

    await relativeCases.reduce(async (previous, testCase) => {
      await previous;
      let relativeStdout = "";
      await runRelinkCli(testCase.argv, {
        loadKitFn: () => kit,
        relinkFn: async () => testCase.rebuiltPath,
        inspectFn: async () => injectedProvenance,
        writeStdout: (chunk) => {
          relativeStdout += chunk;
        },
      });
      const relativeParsed = JSON.parse(relativeStdout);
      assert.equal(relativeParsed.ok, true);
      assert.equal(relativeParsed.outputName, testCase.expectedOutputName);
      assert.equal(relativeParsed.outputSpecified, true);
      assert.deepEqual(relativeParsed.provenance, injectedProvenance);
      assert.equal(relativeStdout.includes(process.cwd()), false);
    }, Promise.resolve());
  });

  it("enforces --target in relink.mjs --compare mode", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-compare-tgt-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kitADir = path.join(tmp, "kit-a");
    const kitBDir = path.join(tmp, "kit-b");
    _createRealArchiveKit(kitADir, tmp, {
      target: "aarch64-apple-darwin",
      includeRelinkSymbols: true,
    });
    _createRealArchiveKit(kitBDir, tmp, {
      target: "aarch64-apple-darwin",
      includeRelinkSymbols: true,
    });
    const kitAPath = path.join(kitADir, "kit.json");
    const kitBPath = path.join(kitBDir, "kit.json");

    const mismatchRun = spawnSync(
      process.execPath,
      [
        RELINK_CLI_PATH,
        "--compare",
        kitAPath,
        kitBPath,
        "--target",
        "x86_64-apple-darwin",
      ],
      { encoding: "utf8" },
    );
    assert.notEqual(mismatchRun.status, 0);
    assert.match(mismatchRun.stderr, /target/i);

    const noTargetRun = spawnSync(
      process.execPath,
      [RELINK_CLI_PATH, "--compare", kitAPath, kitBPath],
      { encoding: "utf8" },
    );
    assert.equal(noTargetRun.status, 0);
    assert.equal(JSON.parse(noTargetRun.stdout).matches, true);

    const matchingTargetRun = spawnSync(
      process.execPath,
      [
        RELINK_CLI_PATH,
        "--compare",
        kitAPath,
        kitBPath,
        "--target",
        "aarch64-apple-darwin",
      ],
      { encoding: "utf8" },
    );
    assert.equal(matchingTargetRun.status, 0);
    assert.equal(JSON.parse(matchingTargetRun.stdout).matches, true);
  });
});

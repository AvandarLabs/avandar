/**
 * Fast fixture unit tests for hardened offline DuckDB verification.
 *
 * Covers pre-compile kit validation in verifyKit and verify.mjs --kit,
 * external PROJ SQLite/CRS verification, pre-lockdown compile-time denial
 * checks, GDAL XLSX driver absence, Mach-O arch/minos/non-system dylib gates,
 * post-sign size measurement, and diagnostic path/SQL redaction.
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
  makeExpectedLinkFlagsFromKitRoot,
} from "./recipeHelpers.mjs";
import {
  classifyProbeFailure,
  makeSafeProbeReport,
  runSignedProbeVerification,
  verifyKit,
} from "./verify.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const VERIFY_CLI_PATH = path.join(MODULE_DIR, "verify.mjs");
const DEFAULT_INPUTS = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "inputs.json"), "utf8"),
);
const DEFAULT_REFERENCE = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "reference-1.5.5.json"), "utf8"),
);

const CPU_TYPE_ARM64 = 0x0100000c;
const CPU_TYPE_X86_64 = 0x01000007;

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

function _sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function _makeMachOArchive(target) {
  const isArm64 = target === "aarch64-apple-darwin";
  const header = Buffer.alloc(32);
  header.writeUInt32LE(0xfeedfacf, 0);
  header.writeInt32LE(isArm64 ? CPU_TYPE_ARM64 : CPU_TYPE_X86_64, 4);
  header.writeInt32LE(isArm64 ? 0 : 3, 8);
  header.writeUInt32LE(1, 12);

  const memberHeader = Buffer.from(
    `${"stub.o".padEnd(16, " ")}${"0".padEnd(12, " ")}${"0".padEnd(6, " ")}${"0".padEnd(6, " ")}${"100644".padEnd(8, " ")}${String(header.length).padEnd(10, " ")}\`\n`,
    "ascii",
  );
  return Buffer.concat([
    Buffer.from("!<arch>\n", "ascii"),
    memberHeader,
    header,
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

function _writeValidProjDb(projDbPath) {
  execFileSync("/usr/bin/sqlite3", [
    projDbPath,
    [
      "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
      "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
      "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
      "INSERT INTO projected_crs VALUES ('EPSG', '3857'), ('EPSG', '2263');",
    ].join(" "),
  ]);
}

function _makeFixtureKit(rootDir, options = {}) {
  const { target = "aarch64-apple-darwin", junkProjDb = false } = options;

  const includeDir = path.join(rootDir, "include");
  const libDir = path.join(rootDir, "lib");
  const projData = path.join(rootDir, "share", "proj");
  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projData, { recursive: true });

  fs.writeFileSync(path.join(includeDir, "duckdb.h"), "/* h */\n");
  fs.writeFileSync(path.join(includeDir, "duckdb.hpp"), "/* hpp */\n");

  const projDbPath = path.join(projData, "proj.db");
  if (junkProjDb) {
    fs.writeFileSync(
      projDbPath,
      Buffer.concat([
        Buffer.from("SQLite format 3\0", "ascii"),
        Buffer.alloc(4096, 0xaa),
      ]),
    );
  } else {
    _writeValidProjDb(projDbPath);
  }

  const archiveBytes = _makeMachOArchive(target);
  KIT_STATIC_ARCHIVES.forEach((archiveName) => {
    fs.writeFileSync(path.join(libDir, archiveName), archiveBytes);
  });

  const expectedLicenses = getExpectedLicenseEntriesFromInputs(DEFAULT_INPUTS);
  const licenses = expectedLicenses.map((entry) => {
    const dest = path.join(rootDir, entry.relativePath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, `${entry.name} ${entry.license}\n`, "utf8");
    return {
      name: entry.name,
      version: entry.version,
      license: entry.license,
      path: dest,
    };
  });

  const artifactDigest = _computeArtifactDigest(rootDir);
  const kit = {
    version: "1.5.5",
    target,
    inputDigest: "a".repeat(64),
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

function _makeValidateOptions() {
  return {
    inspectSymbols: (archivePath) =>
      VALID_TEST_SYMBOLS[path.basename(archivePath)] ?? [],
    inspectGeosCapi: () => "3.14.2dev-CAPI-1.20.5",
  };
}

function _makeValidProbePayload(overrides = {}) {
  return {
    duckdbVersion: DEFAULT_REFERENCE.duckdbVersion,
    parquetFixtureBytes: 1234,
    xlsxDriverRegistered: false,
    env: {
      homeSet: true,
      extensionDirUnset: true,
    },
    projData: {
      source: "embedded_memvfs",
      projVersion: DEFAULT_REFERENCE.projVersion,
      projCompiledVersion: DEFAULT_REFERENCE.projCompiledVersion,
    },
    loadedExtensions: ["core_functions", "icu", "json", "parquet", "spatial"],
    jsonRows: DEFAULT_REFERENCE.jsonRows,
    monthCounts: DEFAULT_REFERENCE.monthCounts,
    monthBreakdown: DEFAULT_REFERENCE.monthBreakdown,
    x: DEFAULT_REFERENCE.x,
    y: DEFAULT_REFERENCE.y,
    projectedCrsPoint: DEFAULT_REFERENCE.projectedCrsPoint,
    intersects: DEFAULT_REFERENCE.intersects,
    disjointIntersects: DEFAULT_REFERENCE.disjointIntersects,
    bufferArea: DEFAULT_REFERENCE.bufferArea,
    denials: {
      preLockdown: {
        excel: {
          install: { denied: true, reasonCode: "compile_time_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
        httpfs: {
          install: { denied: true, reasonCode: "compile_time_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
        pathLoad: { denied: true, reasonCode: "compile_time_disabled" },
      },
      postLockdown: {
        configLock: { denied: true, reasonCode: "configuration_locked" },
        externalAccess: {
          denied: true,
          reasonCode: "external_access_disabled",
        },
        excel: {
          install: { denied: true, reasonCode: "external_access_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
        httpfs: {
          install: { denied: true, reasonCode: "external_access_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
      },
    },
    timingsMs: {
      dbInitMs: 1,
      parquetRoundtripMs: 1,
      lockdownMs: 1,
      queriesMs: 1,
      totalMs: 4,
    },
    ...overrides,
  };
}

function _compileStubProbeBinary(workDir, options = {}) {
  const {
    name = "stub_probe",
    payload = _makeValidProbePayload(),
    exitCode = 0,
    stderrText = "",
    arch = "arm64",
    minos = "15.0",
    linkDylibPath,
  } = options;

  const srcPath = path.join(workDir, `${name}.c`);
  const binPath = path.join(workDir, name);
  const payloadJson = JSON.stringify(payload);
  const escapedStdout = JSON.stringify(payloadJson);
  const escapedStderr = JSON.stringify(stderrText);

  const lines = [
    "#include <stdio.h>",
    ...(linkDylibPath ? ["extern int dep_fn(void);"] : []),
    "int main(void) {",
    ...(linkDylibPath ? ["  volatile int v = dep_fn(); (void)v;"] : []),
    ...(stderrText.length > 0
      ? [`  fprintf(stderr, "%s\\n", ${escapedStderr});`]
      : []),
    ...(exitCode === 0 ? [`  printf("%s\\n", ${escapedStdout});`] : []),
    `  return ${exitCode};`,
    "}",
    "",
  ];
  fs.writeFileSync(srcPath, lines.join("\n"), "utf8");

  const cc = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();

  const args = [
    "-arch",
    arch,
    `-mmacosx-version-min=${minos}`,
    "-isysroot",
    sdk,
    srcPath,
    ...(linkDylibPath ? [linkDylibPath] : []),
    "-o",
    binPath,
  ];
  execFileSync(cc, args);
  return binPath;
}

function _compileStubDylib(workDir, options = {}) {
  const { name = "libstub_dep.dylib", signed = true, arch = "arm64" } = options;
  const srcPath = path.join(workDir, `${name}.c`);
  const dylibPath = path.join(workDir, name);
  fs.writeFileSync(srcPath, "int dep_fn(void) { return 7; }\n", "utf8");

  const cc = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();

  execFileSync(cc, [
    "-shared",
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdk,
    "-install_name",
    dylibPath,
    srcPath,
    "-o",
    dylibPath,
  ]);
  if (signed) {
    execFileSync("codesign", ["--force", "--sign", "-", dylibPath]);
  } else {
    execFileSync("codesign", ["--remove-signature", dylibPath]);
  }
  return dylibPath;
}

describe("verifyKit validation, compile-time denials, post-sign sizing, and redaction", () => {
  it("rejects tampered kit manifests before compiling the probe", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-verify-unit-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const baseKit = _makeFixtureKit(path.join(tmp, "kit"));
    const validateOptions = _makeValidateOptions();

    let compileCalls = 0;
    const compileProbeSpy = async () => {
      compileCalls += 1;
      throw new Error("compileProbe must not be called for invalid kits");
    };

    const mutatedCases = [
      { ...baseKit, artifactDigest: "f".repeat(64) },
      { ...baseKit, extensions: [...baseKit.extensions, "excel"] },
      { ...baseKit, licenses: baseKit.licenses.slice(1) },
      {
        ...baseKit,
        sdk: { ...baseKit.sdk, deploymentTarget: "14.0" },
      },
      {
        ...baseKit,
        linkFlags: [...baseKit.linkFlags].reverse(),
      },
    ];

    await mutatedCases.reduce(async (prev, badKit) => {
      await prev;
      await assert.rejects(
        verifyKit(badKit, {
          validateOptions,
          compileProbeFn: compileProbeSpy,
        }),
      );
    }, Promise.resolve());

    assert.equal(compileCalls, 0);
  });

  it("rejects tampered --kit and conflicting --target in verify.mjs CLI before compilation", (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-verify-privacy-xyz-cli-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kitDir = path.join(tmp, "arm-kit");
    const kit = _makeFixtureKit(kitDir, { target: "aarch64-apple-darwin" });
    const kitPath = path.join(kitDir, "kit.json");

    const mismatchRun = spawnSync(
      process.execPath,
      [VERIFY_CLI_PATH, "--kit", kitPath, "--target", "x86_64-apple-darwin"],
      { encoding: "utf8" },
    );
    assert.notEqual(mismatchRun.status, 0);
    assert.match(mismatchRun.stderr, /target/i);
    assert.equal(
      mismatchRun.stderr.includes("sentinel-verify-privacy-xyz"),
      false,
    );
    assert.equal(mismatchRun.stderr.includes(os.homedir()), false);

    fs.writeFileSync(
      kitPath,
      `${JSON.stringify({ ...kit, artifactDigest: "0".repeat(64) }, null, 2)}\n`,
    );
    const tamperedRun = spawnSync(
      process.execPath,
      [VERIFY_CLI_PATH, "--kit", kitPath],
      { encoding: "utf8" },
    );
    assert.notEqual(tamperedRun.status, 0);
    assert.match(tamperedRun.stderr, /digest/i);
    assert.equal(
      tamperedRun.stderr.includes("sentinel-verify-privacy-xyz"),
      false,
    );
    assert.equal(tamperedRun.stderr.includes(os.homedir()), false);
  });

  it("fails verifyKit with proj_data category and zero leaked paths on header-only junk proj.db", async (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-verify-privacy-xyz-proj-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kit = _makeFixtureKit(path.join(tmp, "junk-proj-kit"), {
      junkProjDb: true,
    });
    const report = await verifyKit(kit, {
      validateOptions: _makeValidateOptions(),
    });

    assert.equal(report.ok, false);
    assert.equal(report.failureCategory, "proj_data");
    assert.equal(report.projData.projDbExists, true);
    assert.equal(report.projData.projDbValidSqlite, false);
    assert.equal(report.projData.requiredCrsPresent, false);
    assert.equal(report.projData.path, undefined);

    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes("sentinel-verify-privacy-xyz"), false);
    assert.equal(serialized.includes(os.homedir()), false);
  });

  it("fails with denial_bypass when pre-lockdown INSTALL is not compile_time_disabled or when XLSX is registered", async (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-verify-denials-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kit = _makeFixtureKit(path.join(tmp, "kit"));
    const validateOptions = _makeValidateOptions();

    const wrongReasonPayload = _makeValidProbePayload();
    wrongReasonPayload.denials.preLockdown.excel.install = {
      denied: true,
      reasonCode: "external_access_disabled",
    };
    const wrongReasonBin = _compileStubProbeBinary(tmp, {
      name: "wrong_reason_probe",
      payload: wrongReasonPayload,
    });
    const wrongReasonReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: wrongReasonBin,
    });
    assert.equal(wrongReasonReport.ok, false);
    assert.equal(wrongReasonReport.failureCategory, "denial_bypass");

    const xlsxPayload = _makeValidProbePayload({ xlsxDriverRegistered: true });
    const xlsxBin = _compileStubProbeBinary(tmp, {
      name: "xlsx_probe",
      payload: xlsxPayload,
    });
    const xlsxReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: xlsxBin,
    });
    assert.equal(xlsxReport.ok, false);
    assert.equal(xlsxReport.failureCategory, "denial_bypass");
    assert.equal(xlsxReport.xlsxDriverRegistered, true);
  });

  it("fails verifyKit on wrong minos, wrong arch, or signed non-system dylib", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-verify-gates-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kit = _makeFixtureKit(path.join(tmp, "kit"));
    const validateOptions = _makeValidateOptions();

    const wrongMinosBin = _compileStubProbeBinary(tmp, {
      name: "wrong_minos",
      minos: "14.0",
    });
    const wrongMinosReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: wrongMinosBin,
    });
    assert.equal(wrongMinosReport.ok, false);
    assert.equal(wrongMinosReport.linkedParts.minos, "14.0");

    const wrongArchBin = _compileStubProbeBinary(tmp, {
      name: "wrong_arch",
      arch: "x86_64",
    });
    const wrongArchReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: wrongArchBin,
    });
    assert.equal(wrongArchReport.ok, false);
    assert.deepEqual(wrongArchReport.linkedParts.archs, ["x86_64"]);

    const signedDylib = _compileStubDylib(tmp, {
      name: "libsigned_dep.dylib",
      signed: true,
    });
    const signedDylibBin = _compileStubProbeBinary(tmp, {
      name: "signed_dylib_probe",
      linkDylibPath: signedDylib,
    });
    // Use a no-op stub signer so dyld allows execution and the explicit
    // nonSystemDylibs gate itself is proven to fail verifyKit.
    const passThroughSignRunner = async (command, args) => {
      if (command === "codesign" && args.includes("-dvv")) {
        return {
          exitCode: 0,
          signal: null,
          stdout: "",
          stderr:
            "Signature=adhoc\nCodeDirectory v=20400 flags=0x10002(adhoc,runtime)\nRuntime Version=15.0.0\n",
          durationMs: 1,
        };
      }
      return {
        exitCode: 0,
        signal: null,
        stdout: "",
        stderr: "",
        durationMs: 1,
      };
    };

    const signedDylibReport = await runSignedProbeVerification({
      kit,
      binaryPath: signedDylibBin,
      signRunner: passThroughSignRunner,
    });
    assert.equal(signedDylibReport.ok, false);
    assert.ok(signedDylibReport.linkedParts.nonSystemDylibs.length > 0);
  });

  it("reports post-sign binary size in report.size and pre-sign size in report.preSignSize", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-verify-size-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kit = _makeFixtureKit(path.join(tmp, "kit"));
    const stubBin = _compileStubProbeBinary(tmp, { name: "size_probe" });
    const preSignSize = fs.statSync(stubBin).size;
    const grownBytes = 4096;

    const growingSignRunner = async (command, args) => {
      if (command === "codesign" && args.includes("--force")) {
        const targetBin = args[args.length - 1];
        fs.appendFileSync(targetBin, Buffer.alloc(grownBytes, 0));
        return {
          exitCode: 0,
          signal: null,
          stdout: "",
          stderr: "",
          durationMs: 1,
        };
      }
      if (command === "codesign" && args.includes("-dvv")) {
        return {
          exitCode: 0,
          signal: null,
          stdout: "",
          stderr:
            "Signature=adhoc\nCodeDirectory v=20400 flags=0x10002(adhoc,runtime)\nRuntime Version=15.0.0\n",
          durationMs: 1,
        };
      }
      return {
        exitCode: 0,
        signal: null,
        stdout: "",
        stderr: "",
        durationMs: 1,
      };
    };

    const report = await runSignedProbeVerification({
      kit,
      binaryPath: stubBin,
      signRunner: growingSignRunner,
    });

    assert.equal(report.ok, true);
    assert.equal(report.preSignSize, preSignSize);
    assert.equal(report.size, preSignSize + grownBytes);
  });

  it("redacts private paths and SQL excerpts across passing, calculation-error, and unsigned-dylib reports", async (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-verify-privacy-xyz-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const kit = _makeFixtureKit(path.join(tmp, "kit"));
    const validateOptions = _makeValidateOptions();

    const passingBin = _compileStubProbeBinary(tmp, { name: "passing_probe" });
    const passingReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: passingBin,
    });
    assert.equal(passingReport.ok, true);
    assert.equal(passingReport.failureCategory, null);
    assert.equal(passingReport.projData.source, "embedded_memvfs");
    assert.equal(passingReport.projData.path, undefined);

    const calcFailBin = _compileStubProbeBinary(tmp, {
      name: "calc_fail_probe",
      exitCode: 20,
      stderrText: `CALCULATION_ERROR: path ${tmp}/fixture.parquet home ${os.homedir()}/secret\nLINE 1: SELECT COUNT(*) FROM read_parquet('${tmp}/fixture.parquet')\n^`,
    });
    const calcFailReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: calcFailBin,
    });
    assert.equal(calcFailReport.ok, false);
    assert.equal(calcFailReport.failureCategory, "calculation");

    const unsignedDylib = _compileStubDylib(tmp, {
      name: "libunsigned_dep.dylib",
      signed: false,
    });
    const unsignedBin = _compileStubProbeBinary(tmp, {
      name: "unsigned_probe",
      linkDylibPath: unsignedDylib,
    });
    const unsignedReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: unsignedBin,
    });
    assert.equal(unsignedReport.ok, false);
    assert.equal(unsignedReport.failureCategory, "unsigned_dependency");

    [passingReport, calcFailReport, unsignedReport].forEach((report) => {
      const json = JSON.stringify(makeSafeProbeReport(report, [tmp]));
      assert.equal(json.includes("sentinel-verify-privacy-xyz"), false);
      assert.equal(json.includes(os.homedir()), false);
      assert.equal(json.includes("read_parquet("), false);
      assert.equal(json.includes("SELECT "), false);
    });
  });

  it("redacts spaced /Volumes paths in verify.mjs CLI errors", () => {
    const missingKitPath = "/Volumes/Private Drive/Client Alpha/kit.json";
    const run = spawnSync(
      process.execPath,
      [VERIFY_CLI_PATH, "--kit", missingKitPath],
      { encoding: "utf8" },
    );

    assert.notEqual(run.status, 0);
    const combined = `${run.stdout}\n${run.stderr}`;
    assert.equal(combined.includes("Private Drive"), false);
    assert.equal(combined.includes("Client Alpha"), false);
    assert.equal(combined.includes("/Volumes/"), false);
    assert.equal(combined.includes(os.homedir()), false);
  });

  it("classifies exitCode 10 without PROJ_DATA special-casing as calculation", () => {
    const result = classifyProbeFailure({
      exitCode: 10,
      stdout: "",
      stderr: "",
    });
    assert.equal(result.category, "calculation");
  });

  it("reuses projPrecheck in runSignedProbeVerification and skips probe compile on damaged proj.db", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-proj-reuse-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const damagedKit = _makeFixtureKit(path.join(tmp, "damaged-kit"), {
      junkProjDb: true,
    });
    let compileCalls = 0;
    const damagedReport = await verifyKit(damagedKit, {
      validateOptions: _makeValidateOptions(),
      compileProbeFn: async () => {
        compileCalls += 1;
        throw new Error("compileProbe must not run when proj.db is damaged");
      },
    });
    assert.equal(damagedReport.ok, false);
    assert.equal(damagedReport.failureCategory, "proj_data");
    assert.equal(compileCalls, 0);

    const validKit = _makeFixtureKit(path.join(tmp, "valid-kit"));
    const stubBin = _compileStubProbeBinary(tmp, { name: "reuse_probe" });

    let projCheckCalls = 0;
    const validReport = await verifyKit(validKit, {
      validateOptions: _makeValidateOptions(),
      probeBinaryOverride: stubBin,
      verifyProjFn: () => {
        projCheckCalls += 1;
        return {
          projDbExists: true,
          projDbValidSqlite: true,
          requiredCrsPresent: true,
          projDbBytes: 4096,
          errorCode: null,
          errorMessage: "",
        };
      },
    });
    assert.equal(validReport.ok, true);
    assert.equal(projCheckCalls, 1);

    // Passing projPrecheck directly to runSignedProbeVerification must skip
    // re-checking kit.projData even if kit.projData points to a missing path.
    const directReport = await runSignedProbeVerification({
      kit: { ...validKit, projData: path.join(tmp, "does-not-exist") },
      binaryPath: stubBin,
      projPrecheck: {
        projDbExists: true,
        projDbValidSqlite: true,
        requiredCrsPresent: true,
        projDbBytes: 4096,
        errorCode: null,
        errorMessage: "",
      },
    });
    assert.equal(directReport.ok, true);
  });
});

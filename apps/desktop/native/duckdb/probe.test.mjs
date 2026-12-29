/**
 * Behavioral tests for offline hardened verification of native DuckDB kits.
 *
 * Covers native arm64 and Rosetta x86_64 probe execution in an empty-HOME
 * no-network sandbox, strict ad-hoc hardened runtime signing without a
 * library-validation exception, embedded PROJ transforms and external PROJ
 * SQLite validation, pre-lockdown compile-time extension denials, XLSX driver
 * absence, diagnostic redaction, and separate categorization of unsigned
 * dependency failures versus calculation failures.
 */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { buildKit, DEFAULT_CACHE_DIR } from "./build.mjs";
import { verifyExternalProjDatabase } from "./probeRunnerHelpers.mjs";
import { classifyProbeFailure, compileProbe, verifyKit } from "./verify.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const OFFLINE_SANDBOX_PROFILE = path.join(MODULE_DIR, "offline.sb");
const VERIFY_CLI_PATH = path.join(MODULE_DIR, "verify.mjs");

const EXPECTED_EXTENSIONS = [
  "core_functions",
  "icu",
  "json",
  "parquet",
  "spatial",
];

function _makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function _loadCachedKit(target) {
  return buildKit({
    target,
    cacheDir: DEFAULT_CACHE_DIR,
    offline: true,
    cacheOnly: true,
  });
}

function _buildUnsignedDylibProbe(workDir) {
  fs.mkdirSync(workDir, { recursive: true });
  const dylibSource = path.join(workDir, "unsigned_dep.c");
  const dylibPath = path.join(workDir, "libunsigned_dep.dylib");
  const mainSource = path.join(workDir, "unsigned_consumer.c");
  const binaryPath = path.join(workDir, "unsigned_consumer");

  fs.writeFileSync(
    dylibSource,
    "int unsigned_dep_value(void) { return 42; }\n",
    "utf8",
  );
  fs.writeFileSync(
    mainSource,
    [
      "#include <stdio.h>",
      "extern int unsigned_dep_value(void);",
      "int main(void) {",
      '  printf("%d\\n", unsigned_dep_value());',
      "  return 0;",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  const clangPath = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdkPath = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();
  const arch = process.arch === "arm64" ? "arm64" : "x86_64";

  execFileSync(clangPath, [
    "-shared",
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdkPath,
    "-install_name",
    dylibPath,
    dylibSource,
    "-o",
    dylibPath,
  ]);

  // Strip the linker-inserted ad-hoc signature so the dylib is unsigned.
  execFileSync("codesign", ["--remove-signature", dylibPath]);

  execFileSync(clangPath, [
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdkPath,
    mainSource,
    dylibPath,
    "-o",
    binaryPath,
  ]);

  return { binaryPath, dylibPath };
}

describe("offline hardened DuckDB spatial verification", () => {
  it("hardened builds calculate from bundled data offline", async () => {
    const kit = await _loadCachedKit("aarch64-apple-darwin");
    const result = await verifyKit(kit);

    assert.equal(result.ok, true);
    assert.equal(result.target, "aarch64-apple-darwin");
    assert.equal(result.validationDisabled, false);
    assert.equal(result.xlsxDriverRegistered, false);
    assert.ok(result.runtimeFlags.includes("runtime"));
    assert.equal(result.codesign.strictlyVerified, true);
    assert.equal(result.codesign.hasHardenedRuntime, true);

    assert.deepEqual(result.monthCounts, [1, 2]);
    assert.ok(Math.abs(result.x - 111319.490793) < 0.01);
    assert.equal(result.intersects, true);
    assert.equal(result.disjointIntersects, false);
    assert.ok(result.bufferArea > 3 && result.bufferArea < 3.15);

    assert.equal(result.projData.source, "embedded_memvfs");
    assert.equal(result.projData.path, undefined);
    assert.equal(result.projData.projDbExists, true);
    assert.equal(result.projData.projDbValidSqlite, true);
    assert.equal(result.projData.requiredCrsPresent, true);
    assert.equal(result.projData.offlineTransformVerified, true);

    assert.equal(result.numericDifferences.allWithinTolerance, true);
    assert.equal(result.referenceComparison.matches, true);
    assert.deepEqual(result.linkedParts.extensions, EXPECTED_EXTENSIONS);
    assert.deepEqual(result.linkedParts.nonSystemDylibs, []);
    assert.deepEqual(result.linkedParts.archs, ["arm64"]);
    assert.equal(
      result.linkedParts.dylibs.some((dylib) =>
        /CoreFoundation|SystemConfiguration/.test(dylib),
      ),
      false,
    );

    assert.equal(result.denials.networkSandboxApplied, true);
    assert.equal(result.denials.freshHomeUsed, true);
    assert.equal(result.denials.extensionCacheUnset, true);
    assert.equal(
      result.denials.preLockdown.excel.install.reasonCode,
      "compile_time_disabled",
    );
    assert.equal(
      result.denials.preLockdown.excel.load.reasonCode,
      "compile_time_disabled",
    );
    assert.equal(
      result.denials.preLockdown.httpfs.install.reasonCode,
      "compile_time_disabled",
    );
    assert.equal(
      result.denials.preLockdown.httpfs.load.reasonCode,
      "compile_time_disabled",
    );
    assert.equal(
      result.denials.preLockdown.pathLoad.reasonCode,
      "compile_time_disabled",
    );
    assert.equal(result.denials.configLockDenied, true);
    assert.equal(result.denials.externalAccessDenied, true);
    assert.equal(result.denials.unselectedExtensions.excel.installDenied, true);
    assert.equal(result.denials.unselectedExtensions.excel.loadDenied, true);
    assert.equal(
      result.denials.unselectedExtensions.httpfs.installDenied,
      true,
    );
    assert.equal(result.denials.unselectedExtensions.httpfs.loadDenied, true);

    assert.ok(result.size > 0);
    assert.ok(result.preSignSize > 0);
    assert.ok(result.time.totalMs > 0);
    assert.deepEqual(result.failures.unsignedDependency, []);
    assert.deepEqual(result.failures.calculation, []);

    const serialized = JSON.stringify(result);
    assert.equal(serialized.includes(os.homedir()), false);
    assert.equal(serialized.includes("read_parquet"), false);
  });

  it("verifies x86_64 kit via Rosetta under hardened runtime offline", async () => {
    const kit = await _loadCachedKit("x86_64-apple-darwin");
    const result = await verifyKit(kit);

    assert.equal(result.ok, true);
    assert.equal(result.target, "x86_64-apple-darwin");
    assert.equal(
      result.executionMode,
      process.arch === "arm64" ? "rosetta-x86_64" : "native",
    );
    assert.equal(result.validationDisabled, false);
    assert.equal(result.xlsxDriverRegistered, false);
    assert.ok(result.runtimeFlags.includes("runtime"));
    assert.deepEqual(result.linkedParts.archs, ["x86_64"]);
    assert.deepEqual(result.linkedParts.extensions, EXPECTED_EXTENSIONS);
    assert.deepEqual(result.linkedParts.nonSystemDylibs, []);
    assert.equal(
      result.linkedParts.dylibs.some((dylib) =>
        /CoreFoundation|SystemConfiguration/.test(dylib),
      ),
      false,
    );

    assert.equal(result.projData.source, "embedded_memvfs");
    assert.equal(result.projData.path, undefined);
    assert.equal(result.projData.requiredCrsPresent, true);
    assert.equal(
      result.denials.preLockdown.excel.install.reasonCode,
      "compile_time_disabled",
    );
    assert.equal(
      result.denials.preLockdown.pathLoad.reasonCode,
      "compile_time_disabled",
    );

    assert.deepEqual(result.monthCounts, [1, 2]);
    assert.ok(Math.abs(result.x - 111319.490793) < 0.01);
    assert.equal(result.intersects, true);
    assert.ok(result.bufferArea > 3 && result.bufferArea < 3.15);
    assert.equal(result.numericDifferences.allWithinTolerance, true);
    assert.equal(result.referenceComparison.matches, true);
    assert.equal(result.denials.unselectedExtensions.excel.loadDenied, true);
    assert.equal(result.denials.unselectedExtensions.httpfs.loadDenied, true);

    const serialized = JSON.stringify(result);
    assert.equal(serialized.includes(os.homedir()), false);
    assert.equal(serialized.includes("read_parquet"), false);
  });

  it("detects library validation disabled when entitlement exception is added", async (t) => {
    const tempDir = _makeTempDir("duckdb-probe-entitlement-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = await _loadCachedKit("aarch64-apple-darwin");
    const compiled = await compileProbe(kit, {
      outputPath: path.join(tempDir, "probe"),
    });
    const entitlementsPath = path.join(tempDir, "disable-lv.plist");
    fs.writeFileSync(
      entitlementsPath,
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0"><dict>',
        "  <key>com.apple.security.cs.disable-library-validation</key>",
        "  <true/>",
        "</dict></plist>",
        "",
      ].join("\n"),
      "utf8",
    );

    const result = await verifyKit(kit, {
      probeBinaryOverride: compiled.binaryPath,
      entitlementsPath,
    });

    assert.equal(result.validationDisabled, true);
    assert.equal(result.ok, false);
    assert.ok(result.failures.codesign.length > 0);
  });

  it("categorizes unsigned dependency failures separately from calculation failures", async (t) => {
    const tempDir = _makeTempDir("duckdb-probe-failure-kinds-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = await _loadCachedKit("aarch64-apple-darwin");
    const { binaryPath: unsignedProbeBinary } = _buildUnsignedDylibProbe(
      path.join(tempDir, "unsigned"),
    );

    const unsignedResult = await verifyKit(kit, {
      probeBinaryOverride: unsignedProbeBinary,
    });

    assert.equal(unsignedResult.ok, false);
    assert.equal(unsignedResult.failureCategory, "unsigned_dependency");
    assert.ok(unsignedResult.failures.unsignedDependency.length > 0);
    assert.deepEqual(unsignedResult.failures.calculation, []);
    assert.ok(unsignedResult.denials.unsignedDependencyErrors.length > 0);

    const compiled = await compileProbe(kit, {
      outputPath: path.join(tempDir, "probe-calc"),
    });
    const mismatchedReference = {
      duckdbVersion: "v1.5.5",
      jsonRows: [
        { id: 1, category: "alpha", weight: 10, flag: true },
        { id: 2, category: "beta", weight: 20, flag: false },
        { id: 3, category: "gamma", weight: 30, flag: true },
      ],
      monthCounts: [1, 2],
      monthBreakdown: [
        { month: "2026-01", count: 1 },
        { month: "2026-02", count: 2 },
      ],
      x: 999999.0,
      y: 0,
      projectedCrsPoint: { x: 988212.237182985, y: 211939.27856831535 },
      intersects: true,
      disjointIntersects: false,
      bufferArea: 3.121445152258052,
    };

    const calcResult = await verifyKit(kit, {
      probeBinaryOverride: compiled.binaryPath,
      referenceOverride: mismatchedReference,
    });

    assert.equal(calcResult.ok, false);
    assert.equal(calcResult.failureCategory, "calculation");
    assert.ok(calcResult.failures.calculation.length > 0);
    assert.deepEqual(calcResult.failures.unsignedDependency, []);
    assert.equal(calcResult.numericDifferences.allWithinTolerance, false);
  });

  it("classifies dyld signature errors as unsigned_dependency and SQL errors as calculation", () => {
    const dyldClass = classifyProbeFailure({
      stderr:
        "dyld: Library not loaded: /tmp/libgeos_c.dylib\nReason: code signature in (/tmp/libgeos_c.dylib) not valid for use in process: mapped file has no cdhash, completely unsigned",
      signal: "SIGABRT",
      exitCode: null,
    });
    assert.equal(dyldClass.category, "unsigned_dependency");

    const sqlClass = classifyProbeFailure({
      stderr: "Binder Error: Referenced column not found",
      signal: null,
      exitCode: 1,
    });
    assert.equal(sqlClass.category, "calculation");
  });

  it("rejects tampered projData overrides and missing external proj.db", async (t) => {
    const tempDir = _makeTempDir("duckdb-probe-missing-proj-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = await _loadCachedKit("aarch64-apple-darwin");
    const emptyProjDir = path.join(tempDir, "empty-proj");
    fs.mkdirSync(emptyProjDir, { recursive: true });

    await assert.rejects(
      verifyKit({
        ...kit,
        projData: emptyProjDir,
      }),
      /kit directory|inside/i,
    );

    const missingCheck = verifyExternalProjDatabase(emptyProjDir);
    assert.equal(missingCheck.projDbExists, false);
    assert.equal(missingCheck.projDbValidSqlite, false);
    assert.equal(missingCheck.requiredCrsPresent, false);
  });

  it("denies outbound network connections under offline.sb", () => {
    assert.ok(fs.existsSync(OFFLINE_SANDBOX_PROFILE));

    const run = spawnSync(
      "sandbox-exec",
      [
        "-f",
        OFFLINE_SANDBOX_PROFILE,
        "/usr/bin/python3",
        "-c",
        'import socket; s = socket.socket(); s.settimeout(2); s.connect(("1.1.1.1", 80))',
      ],
      { encoding: "utf8" },
    );

    assert.notEqual(run.status, 0);
    assert.match(
      `${run.stdout}\n${run.stderr}`,
      /Operation not permitted|PermissionError|EPERM/i,
    );
  });

  it("exits nonzero from verify.mjs CLI when results mismatch reference", (t) => {
    const tempDir = _makeTempDir("duckdb-probe-cli-mismatch-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const badReferencePath = path.join(tempDir, "bad-reference.json");
    fs.writeFileSync(
      badReferencePath,
      JSON.stringify({
        duckdbVersion: "v1.5.5",
        jsonRows: [],
        monthCounts: [3],
        monthBreakdown: [{ month: "2026-02", count: 3 }],
        x: 0,
        y: 0,
        projectedCrsPoint: { x: 0, y: 0 },
        intersects: false,
        disjointIntersects: true,
        bufferArea: 0,
      }),
      "utf8",
    );

    const run = spawnSync(
      process.execPath,
      [
        VERIFY_CLI_PATH,
        "--target",
        "aarch64-apple-darwin",
        "--reference",
        badReferencePath,
      ],
      { encoding: "utf8" },
    );

    assert.notEqual(run.status, 0);
    const parsed = JSON.parse(run.stdout);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.failureCategory, "calculation");
    assert.ok(parsed.failures.calculation.length > 0);
    assert.equal(run.stdout.includes(os.homedir()), false);
    assert.equal(run.stderr.includes(os.homedir()), false);
    assert.equal(run.stdout.includes("read_parquet"), false);
  });
});

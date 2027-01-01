/**
 * Unit tests for Mach-O gates, post-sign sizing, diagnostic redaction, and
 * PROJ precheck reuse in `verify.mjs`.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import {
  classifyProbeFailure,
  makeSafeProbeReport,
  runSignedProbeVerification,
  verifyKit,
} from "../verify.mjs";
import {
  compileStubDylib,
  compileStubProbeBinary,
  makeFixtureKit,
  makeValidateOptions,
  VERIFY_CLI_PATH,
} from "./fixtures.mjs";

/**
 * Registers verification gate, sizing, redaction, and PROJ reuse unit tests.
 * Called by `verify.test.mjs`.
 */
export function registerVerifyGateTests() {
  it("fails verifyKit on wrong minos, wrong arch, or signed non-system dylib", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-verify-gates-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = makeFixtureKit(path.join(tempDir, "kit"));
    const validateOptions = makeValidateOptions();

    const wrongMinosBin = compileStubProbeBinary(tempDir, {
      name: "wrong_minos",
      minos: "14.0",
    });
    const wrongMinosReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: wrongMinosBin,
    });
    assert.equal(wrongMinosReport.ok, false);
    assert.equal(wrongMinosReport.linkedParts.minos, "14.0");

    const wrongArchBin = compileStubProbeBinary(tempDir, {
      name: "wrong_arch",
      arch: "x86_64",
    });
    const wrongArchReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: wrongArchBin,
    });
    assert.equal(wrongArchReport.ok, false);
    assert.deepEqual(wrongArchReport.linkedParts.archs, ["x86_64"]);

    const signedDylib = compileStubDylib(tempDir, {
      name: "libsigned_dep.dylib",
      signed: true,
    });
    const signedDylibBin = compileStubProbeBinary(tempDir, {
      name: "signed_dylib_probe",
      linkDylibPath: signedDylib,
    });
    // Use a no-op stub signer so dyld allows execution and the explicit
    // nonSystemDylibs gate itself is proven to fail verifyKit.
    const passThroughSignRunner = async (command, args) => {
      const stderr =
        command === "codesign" && args.includes("-dvv")
          ? "Signature=adhoc\nCodeDirectory v=20400 flags=0x10002(adhoc,runtime)\nRuntime Version=15.0.0\n"
          : "";
      return { exitCode: 0, signal: null, stdout: "", stderr, durationMs: 1 };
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-verify-size-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = makeFixtureKit(path.join(tempDir, "kit"));
    const stubBin = compileStubProbeBinary(tempDir, { name: "size_probe" });
    const preSignSize = fs.statSync(stubBin).size;
    const grownBytes = 4096;

    const growingSignRunner = async (command, args) => {
      if (command === "codesign" && args.includes("--force")) {
        fs.appendFileSync(args[args.length - 1], Buffer.alloc(grownBytes, 0));
      }
      const stderr =
        command === "codesign" && args.includes("-dvv")
          ? "Signature=adhoc\nCodeDirectory v=20400 flags=0x10002(adhoc,runtime)\nRuntime Version=15.0.0\n"
          : "";
      return { exitCode: 0, signal: null, stdout: "", stderr, durationMs: 1 };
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-verify-privacy-xyz-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = makeFixtureKit(path.join(tempDir, "kit"));
    const validateOptions = makeValidateOptions();

    const passingBin = compileStubProbeBinary(tempDir, {
      name: "passing_probe",
    });
    const passingReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: passingBin,
    });
    assert.equal(passingReport.ok, true);
    assert.equal(passingReport.failureCategory, null);
    assert.equal(passingReport.projData.source, "embedded_memvfs");
    assert.equal(passingReport.projData.path, undefined);

    const calcFailBin = compileStubProbeBinary(tempDir, {
      name: "calc_fail_probe",
      exitCode: 20,
      stderrText: `CALCULATION_ERROR: path ${tempDir}/fixture.parquet home ${os.homedir()}/secret\nLINE 1: SELECT COUNT(*) FROM read_parquet('${tempDir}/fixture.parquet')\n^`,
    });
    const calcFailReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: calcFailBin,
    });
    assert.equal(calcFailReport.ok, false);
    assert.equal(calcFailReport.failureCategory, "calculation");

    const unsignedDylib = compileStubDylib(tempDir, {
      name: "libunsigned_dep.dylib",
      signed: false,
    });
    const unsignedBin = compileStubProbeBinary(tempDir, {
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
      const json = JSON.stringify(makeSafeProbeReport(report, [tempDir]));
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-proj-reuse-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const damagedKit = makeFixtureKit(path.join(tempDir, "damaged-kit"), {
      junkProjDb: true,
    });
    let compileCalls = 0;
    const damagedReport = await verifyKit(damagedKit, {
      validateOptions: makeValidateOptions(),
      compileProbeFn: async () => {
        compileCalls += 1;
        throw new Error("compileProbe must not run when proj.db is damaged");
      },
    });
    assert.equal(damagedReport.ok, false);
    assert.equal(damagedReport.failureCategory, "proj_data");
    assert.equal(compileCalls, 0);

    const validKit = makeFixtureKit(path.join(tempDir, "valid-kit"));
    const stubBin = compileStubProbeBinary(tempDir, { name: "reuse_probe" });

    let projCheckCalls = 0;
    const validReport = await verifyKit(validKit, {
      validateOptions: makeValidateOptions(),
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
      kit: { ...validKit, projData: path.join(tempDir, "does-not-exist") },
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
}

/**
 * Fast fixture unit tests for hardened offline DuckDB verification.
 *
 * Covers pre-compile kit validation in verifyKit and verify.mjs --kit,
 * external PROJ SQLite/CRS verification, pre-lockdown compile-time denial
 * checks, GDAL XLSX driver absence, Mach-O arch/minos/non-system dylib gates,
 * post-sign size measurement, and diagnostic path/SQL redaction.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { verifyKit } from "./verify.mjs";
import {
  compileStubProbeBinary,
  makeFixtureKit,
  makeValidateOptions,
  makeValidProbePayload,
  VERIFY_CLI_PATH,
} from "./verifyTest/fixtures.mjs";
import { registerVerifyGateTests } from "./verifyTest/gatesSuite.mjs";

describe("verifyKit validation, compile-time denials, post-sign sizing, and redaction", () => {
  it("rejects tampered kit manifests before compiling the probe", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-verify-unit-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const baseKit = makeFixtureKit(path.join(tempDir, "kit"));
    const validateOptions = makeValidateOptions();

    let compileCalls = 0;
    const compileProbeSpy = async () => {
      compileCalls += 1;
      throw new Error("compileProbe must not be called for invalid kits");
    };

    const mutatedCases = [
      { ...baseKit, artifactDigest: "f".repeat(64) },
      { ...baseKit, extensions: [...baseKit.extensions, "excel"] },
      { ...baseKit, licenses: baseKit.licenses.slice(1) },
      { ...baseKit, sdk: { ...baseKit.sdk, deploymentTarget: "14.0" } },
      { ...baseKit, linkFlags: [...baseKit.linkFlags].reverse() },
    ];

    for (const badKit of mutatedCases) {
      await assert.rejects(
        verifyKit(badKit, {
          validateOptions,
          compileProbeFn: compileProbeSpy,
        }),
      );
    }

    assert.equal(compileCalls, 0);
  });

  it("rejects tampered --kit and conflicting --target in verify.mjs CLI before compilation", (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-verify-privacy-xyz-cli-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kitDir = path.join(tempDir, "arm-kit");
    const kit = makeFixtureKit(kitDir, { target: "aarch64-apple-darwin" });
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-verify-privacy-xyz-proj-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = makeFixtureKit(path.join(tempDir, "junk-proj-kit"), {
      junkProjDb: true,
    });
    const report = await verifyKit(kit, {
      validateOptions: makeValidateOptions(),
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-verify-denials-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = makeFixtureKit(path.join(tempDir, "kit"));
    const validateOptions = makeValidateOptions();

    const wrongReasonPayload = makeValidProbePayload();
    wrongReasonPayload.denials.preLockdown.excel.install = {
      denied: true,
      reasonCode: "external_access_disabled",
    };
    const wrongReasonBin = compileStubProbeBinary(tempDir, {
      name: "wrong_reason_probe",
      payload: wrongReasonPayload,
    });
    const wrongReasonReport = await verifyKit(kit, {
      validateOptions,
      probeBinaryOverride: wrongReasonBin,
    });
    assert.equal(wrongReasonReport.ok, false);
    assert.equal(wrongReasonReport.failureCategory, "denial_bypass");

    const xlsxPayload = makeValidProbePayload({ xlsxDriverRegistered: true });
    const xlsxBin = compileStubProbeBinary(tempDir, {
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

  registerVerifyGateTests();
});

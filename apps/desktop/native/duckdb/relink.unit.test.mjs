/**
 * Fast fixture unit tests for LGPL GEOS source rebuild safety, flag parity,
 * base-kit validation in relink and relink.mjs --kit, and artifact-backed
 * clean-build repeatability comparisons.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { makeBuildEnvFromHost, makeGeosCmakeArgs } from "./recipeHelpers.mjs";
import { buildGeosFromSource } from "./relink.mjs";
import { registerRelinkCliAndCompareTests } from "./relinkUnitTest/cliAndCompareSuite.mjs";
import { makeFakeGeosTarballAndInputs } from "./relinkUnitTest/fixtures.mjs";
import { getTargetConfigFromTarget } from "./toolchainHelpers.mjs";

describe("relink safety guards, flag parity, validation, and artifact-backed clean-build comparison", () => {
  it("rejects non-empty outputDir in buildGeosFromSource without modifying existing files", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-geos-guard-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const { tarPath, inputsOverride } = makeFakeGeosTarballAndInputs(tempDir);
    const occupiedDir = path.join(tempDir, "occupied-output");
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
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-geos-fail-"));
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const { tarPath, inputsOverride } = makeFakeGeosTarballAndInputs(tempDir);
    const destParent = path.join(tempDir, "dest-parent");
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
    assert.deepEqual(fs.readdirSync(destParent), []);
  });

  it("passes canonical makeGeosCmakeArgs and sanitized build env in buildGeosFromSource", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-geos-flags-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const { tarPath, inputsOverride } = makeFakeGeosTarballAndInputs(tempDir);
    const outputDir = path.join(tempDir, "geos-flag-check");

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

  registerRelinkCliAndCompareTests();
});

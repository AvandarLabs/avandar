/**
 * Cross-process cache locking, stale lock recovery, and failure cleanup tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { buildKit } from "../build.mjs";
import {
  getDeadPid,
  makeChildBuildScript,
  prepareCacheMissKey,
  runChildNodeScript,
  waitForFiles,
} from "./childProcessHelpers.mjs";
import {
  FAKE_TOOLCHAIN,
  fakeInspectGeosCapi,
  fakeInspectSymbols,
  makeFakeBuildRunner,
  makeFixtureKitDirectory,
  makeTempDir,
  makeTestInputs,
} from "./fixtures.mjs";

/**
 * Registers cross-process cache locking, stale lock recovery, and failure
 * cleanup tests. Called by `build.test.mjs`.
 */
export function registerLockingTests() {
  it("cleans up workDir and stagingDir when buildRunner fails", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-fail-cleanup-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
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
    const cacheDir = makeTempDir("duckdb-kit-concurrent-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({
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
    const cacheDir = makeTempDir("duckdb-kit-aged-corrupt-lock-");
    const auxDir = makeTempDir("duckdb-kit-aged-corrupt-aux-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
      fs.rmSync(auxDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("aged-corrupt-owner-bytes"),
      },
    });
    const inputsFile = path.join(cacheDir, "inputs.json");
    fs.writeFileSync(inputsFile, JSON.stringify(inputsOverride, null, 2));

    const { inputDigest, versionDir, workParent } = await prepareCacheMissKey({
      cacheDir,
      inputsOverride,
    });

    const templateDir = path.join(auxDir, "template");
    makeFixtureKitDirectory({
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
    const script = makeChildBuildScript({
      cacheDir,
      inputsFile,
      templateDir,
      buildLogPath,
      delayMs: 40,
      concurrency: 2,
    });

    const result = await runChildNodeScript(script, { timeoutMs: 10_000 });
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
    const deadPid = getDeadPid();
    const scenarios = [`owner-${deadPid}-dead.json`, "owner.json"];

    for (const ownerFileName of scenarios) {
      const cacheDir = makeTempDir("duckdb-kit-dead-pid-race-");
      const auxDir = makeTempDir("duckdb-kit-dead-pid-aux-");
      t.after(() => {
        fs.rmSync(cacheDir, { recursive: true, force: true });
        fs.rmSync(auxDir, { recursive: true, force: true });
      });

      const inputsOverride = makeTestInputs(cacheDir, {
        duckdb: {
          version: "1.5.5",
          bytes: Buffer.from(`dead-pid-race-${ownerFileName}`),
        },
      });
      const inputsFile = path.join(cacheDir, "inputs.json");
      fs.writeFileSync(inputsFile, JSON.stringify(inputsOverride, null, 2));

      const { inputDigest, versionDir, workParent } = await prepareCacheMissKey(
        {
          cacheDir,
          inputsOverride,
        },
      );

      const templateDir = path.join(auxDir, "template");
      makeFixtureKitDirectory({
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

      const childPromiseA = runChildNodeScript(
        makeChildBuildScript({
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
      const childPromiseB = runChildNodeScript(
        makeChildBuildScript({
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

      await waitForFiles([readyA, readyB], Date.now() + 8000);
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
    }
  });
}

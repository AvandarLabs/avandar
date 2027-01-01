/**
 * Staging cleanup, workDir publish ordering, and damaged cache rejection tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { buildKit } from "../build.mjs";
import { prepareCacheMissKey } from "./childProcessHelpers.mjs";
import {
  FAKE_TOOLCHAIN,
  fakeInspectArchs,
  fakeInspectGeosCapi,
  fakeInspectSymbols,
  makeFakeBuildRunner,
  makeFixtureKitDirectory,
  makeTempDir,
  makeTestInputs,
} from "./fixtures.mjs";

/**
 * Registers staging cleanup, workdir publish ordering, and damaged cache
 * rejection tests. Called by `build.test.mjs`.
 */
export function registerStagingAndCacheTests() {
  it("removes prior same-key staging and work leftovers unless keepWorkDir is true", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-leftovers-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("leftover-cleanup-bytes"),
      },
    });

    const { inputDigest, versionDir, finalKitDir, workParent } =
      await prepareCacheMissKey({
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
      inspectArchs: fakeInspectArchs,
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({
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
      inspectArchs: fakeInspectArchs,
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({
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
    const cacheDir = makeTempDir("duckdb-kit-prepublish-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("prepublish-cleanup-bytes"),
      },
    });

    const { finalKitDir } = await prepareCacheMissKey({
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
          inspectArchs: fakeInspectArchs,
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
            return fakeInspectSymbols(archivePath);
          },
          inspectGeosCapi: fakeInspectGeosCapi,
          buildRunner: makeFakeBuildRunner({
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
      inspectArchs: fakeInspectArchs,
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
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
      inspectArchs: fakeInspectArchs,
      inspectSymbols: (archivePath) => {
        if (archivePath.startsWith(finalKitDir)) {
          keptWorkDirExistedAtPostPublish = fs.existsSync(keptWorkDir);
        }
        return fakeInspectSymbols(archivePath);
      },
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({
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
    const cacheDir = makeTempDir("duckdb-kit-damaged-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner(),
    });

    fs.appendFileSync(publishedKit.library, Buffer.from("corrupted"));

    await assert.rejects(
      buildKit({
        target: "aarch64-apple-darwin",
        cacheDir,
        offline: true,
        inputsOverride,
        toolchainOverride: FAKE_TOOLCHAIN,
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
        buildRunner: makeFakeBuildRunner(),
      }),
      /digest/i,
    );
  });

  it("rejects cached kit whose manifest points to another directory", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-wrong-dir-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner(),
    });

    const decoyDir = path.join(cacheDir, "decoy-kit");
    const decoyKit = makeFixtureKitDirectory({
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
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
        buildRunner: makeFakeBuildRunner(),
      }),
      /kit directory|inside/i,
    );
  });

  it("does not publish cache directory when staged build fails validation", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-atomic-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
        buildRunner: makeFakeBuildRunner({
          binaryTarget: "x86_64-apple-darwin",
        }),
      }),
      /target/i,
    );

    const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
    const entries = fs.existsSync(versionDir) ? fs.readdirSync(versionDir) : [];
    assert.deepEqual(entries, []);
  });
}

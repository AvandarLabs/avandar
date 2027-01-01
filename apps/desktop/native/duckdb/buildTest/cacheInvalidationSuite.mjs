/**
 * Kit cache key invalidation and cacheOnly unit tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { buildKit } from "../build.mjs";
import {
  FAKE_TOOLCHAIN,
  fakeInspectGeosCapi,
  fakeInspectSymbols,
  makeFakeBuildRunner,
  makeTempDir,
  makeTestInputs,
  MODULE_DIR,
} from "./fixtures.mjs";

/**
 * Registers kit cache key invalidation and cacheonly unit tests. Called by
 * `build.test.mjs`.
 */
export function registerCacheInvalidationTests() {
  it("invalidates cached kit when inputs, recipe, sha512, vendoredNotices, or buildOptions change and records build timing", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-cache-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsV1 = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 5);
    assert.notEqual(sha512DigestChangedKit.inputDigest, firstKit.inputDigest);

    const sha512ChangedInputs = makeTestInputs(cacheDir, {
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
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
        buildRunner: makeFakeBuildRunner({ onBuild }),
      }),
      /SHA-512/i,
    );

    const inputsV2 = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
    });

    assert.equal(buildCount, 7);
    assert.notEqual(debugKit.inputDigest, rebuiltKit.inputDigest);
  });

  it("invalidates cached kit when targetConfig or repoLicenseFile bytes change without recipeSha256Override", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-real-recipe-");
    const recipeCopyDir = makeTempDir("duckdb-kit-recipe-copy-");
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

    const inputsOverride = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
    });
    assert.equal(buildCount, 1);

    const warmKit = await buildKit({
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      recipeModuleDir: recipeCopyDir,
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner({ onBuild }),
    });
    assert.equal(buildCount, 3);
    assert.notEqual(
      targetConfigChangedKit.inputDigest,
      noticeUpdatedKit.inputDigest,
    );
  });

  it("rejects cacheOnly immediately on a cache miss without invoking buildRunner", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-cache-only-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
        buildRunner: makeFakeBuildRunner({
          onBuild: () => {
            buildCount += 1;
          },
        }),
      }),
      /Cached kit not found/i,
    );
    assert.equal(buildCount, 0);
  });
}

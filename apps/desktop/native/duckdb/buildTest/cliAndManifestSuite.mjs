/**
 * CLI redaction, warm lookup, manifest pinning, and archive notice mapping
 * tests.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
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
  REQUIRED_EXTENSIONS,
  VALID_TEST_SYMBOLS,
} from "./fixtures.mjs";

/**
 * Registers cli redaction, warm lookup, manifest pinning, and archive notice
 * mapping tests. Called by `build.test.mjs`.
 */
export function registerCliAndManifestTests() {
  it("rejects missing extensions.cmake and drifted commit metadata", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-metadata-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
        inspectSymbols: fakeInspectSymbols,
        inspectGeosCapi: fakeInspectGeosCapi,
        buildRunner: makeFakeBuildRunner(),
      }),
      /commit|ref/i,
    );
  });

  it("completes warm cache lookup when ninja is absent from PATH", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-no-ninja-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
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
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner(),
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

    const sourceByName = new Map(
      inputs.sources.map((source) => [source.name, source]),
    );
    const sourceNames = [...sourceByName.keys()];
    assert.ok(sourceNames.includes("duckdb"));
    assert.ok(sourceNames.includes("duckdb-spatial"));
    assert.equal(sourceByName.get("duckdb").ref, inputs.duckdbCommit);
    assert.equal(sourceByName.get("duckdb-spatial").ref, inputs.spatialCommit);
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
}

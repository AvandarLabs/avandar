/**
 * Unit tests for `relink.mjs` CLI output redaction, `--compare` target
 * enforcement, and artifact-backed clean-build comparison.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import {
  compareCleanBuilds,
  getArtifactInventoryFromKit,
  relink,
  runRelinkCli,
} from "../relink.mjs";
import {
  createRealArchiveKit,
  RELINK_CLI_PATH,
  VALID_TEST_SYMBOLS,
} from "./fixtures.mjs";

/**
 * Registers relink CLI, redaction, and clean-build comparison unit tests.
 * Called by `relink.unit.test.mjs`.
 */
export function registerRelinkCliAndCompareTests() {
  it("rejects tampered base kits in relink() and conflicting target in relink.mjs --kit before compiling", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "sentinel-relink-privacy-xyz-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kitDir = path.join(tempDir, "arm-kit");
    const kit = createRealArchiveKit(kitDir, tempDir, {
      target: "aarch64-apple-darwin",
    });

    const tamperedKit = { ...kit, artifactDigest: "0".repeat(64) };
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-compare-unit-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kitA = createRealArchiveKit(path.join(tempDir, "kit-a"), tempDir);
    const kitB = createRealArchiveKit(path.join(tempDir, "kit-b"), tempDir);

    const inventory = getArtifactInventoryFromKit(kitA);
    assert.equal(inventory.length, 14);
    assert.equal(
      inventory.find((entry) => entry.name === "libduckdb_static.a").version,
      "1.5.5",
    );
    assert.equal(
      inventory.find((entry) => entry.name === "libgeos_c.a").version,
      "3.14.2dev-CAPI-1.20.5",
    );

    const matching = compareCleanBuilds(kitA, kitB);
    assert.equal(matching.matches, true);
    assert.deepEqual(matching.differences, []);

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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-relink-out-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kit = createRealArchiveKit(path.join(tempDir, "kit"), tempDir, {
      target: "aarch64-apple-darwin",
      includeRelinkSymbols: true,
    });
    const stubProbe = path.join(tempDir, "stub_probe.cpp");
    fs.writeFileSync(stubProbe, "int main() { return 0; }\n", "utf8");
    const outBinary = path.join(tempDir, "out", "relinked-probe");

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

    for (const testCase of relativeCases) {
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
    }
  });

  it("enforces --target in relink.mjs --compare mode", (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-compare-tgt-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const kitADir = path.join(tempDir, "kit-a");
    const kitBDir = path.join(tempDir, "kit-b");
    createRealArchiveKit(kitADir, tempDir, {
      target: "aarch64-apple-darwin",
      includeRelinkSymbols: true,
    });
    createRealArchiveKit(kitBDir, tempDir, {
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
}

/**
 * Kit license, SDK, path containment, and GEOS separation validation tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { loadAndValidateKitFromPath, validateKit } from "../build.mjs";
import {
  EXPECTED_GEOS_CAPI,
  FAKE_TOOLCHAIN,
  fakeInspectArchs,
  fakeInspectGeosCapi,
  fakeInspectSymbols,
  makeFixtureKitDirectory,
  makeTempDir,
  VALID_TEST_SYMBOLS,
} from "./fixtures.mjs";

/**
 * Registers kit license, sdk, path containment, and geos separation validation
 * tests. Called by `build.test.mjs`.
 */
export function registerValidationPolicyTests() {
  it("rejects missing or empty notices, drifted SDK metadata, RegisterOGRXLSX, and wrong GEOS CAPI", (t) => {
    const tempDir = makeTempDir("duckdb-kit-strict-validate-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const missingVendoredNotice = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "missing-notice"),
      dropLicenseName: "duckdb/mbedtls",
    });
    assert.throws(
      () =>
        validateKit(missingVendoredNotice, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /license|notice|mbedtls/i,
    );

    const emptyNotice = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "empty-notice"),
      emptyLicenseName: "geos",
    });
    assert.throws(
      () =>
        validateKit(emptyNotice, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /empty|license/i,
    );

    const driftedDeploymentTarget = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "drifted-sdk"),
      overrideSdk: {
        deploymentTarget: "14.0",
        macosSdkVersion: FAKE_TOOLCHAIN.macosSdkVersion,
        compilerVersion: FAKE_TOOLCHAIN.compilerVersion,
      },
    });
    assert.throws(
      () =>
        validateKit(driftedDeploymentTarget, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /deploymentTarget|sdk/i,
    );

    const missingSdk = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "missing-sdk"),
      overrideSdk: null,
    });
    assert.throws(
      () =>
        validateKit(missingSdk, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /sdk/i,
    );

    const validKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "valid-for-symbol-checks"),
    });

    const symbolsWithXlsx = (archivePath) => {
      if (path.basename(archivePath) === "libgdal.a") {
        return [...VALID_TEST_SYMBOLS["libgdal.a"], "_RegisterOGRXLSX"];
      }
      return fakeInspectSymbols(archivePath);
    };
    assert.throws(
      () =>
        validateKit(validKit, {
          inspectSymbols: symbolsWithXlsx,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /RegisterOGRXLSX|xlsx/i,
    );

    assert.throws(
      () =>
        validateKit(validKit, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: () => "3.14.1-CAPI-1.20.4",
        }),
      /GEOS CAPI|3\.14\.2dev-CAPI-1\.20\.5/i,
    );
  });

  it("rejects tampered artifactDigest, missing kit.json, and conflicting target in loadAndValidateKitFromPath", (t) => {
    const tempDir = makeTempDir("duckdb-kit-loader-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    assert.throws(
      () =>
        loadAndValidateKitFromPath(path.join(tempDir, "absent", "kit.json"), {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /not found|manifest/i,
    );

    const kitDir = path.join(tempDir, "valid-kit");
    const validKit = makeFixtureKitDirectory({
      rootDir: kitDir,
      target: "aarch64-apple-darwin",
    });

    const loaded = loadAndValidateKitFromPath(kitDir, {
      expectedTarget: "aarch64-apple-darwin",
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
    });
    assert.equal(loaded.artifactDigest, validKit.artifactDigest);

    assert.throws(
      () =>
        loadAndValidateKitFromPath(path.join(kitDir, "kit.json"), {
          expectedTarget: "x86_64-apple-darwin",
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /target/i,
    );

    const tamperedManifest = {
      ...validKit,
      artifactDigest: "0".repeat(64),
    };
    fs.writeFileSync(
      path.join(kitDir, "kit.json"),
      `${JSON.stringify(tamperedManifest, null, 2)}\n`,
    );
    assert.throws(
      () =>
        loadAndValidateKitFromPath(path.join(kitDir, "kit.json"), {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /digest/i,
    );
  });

  it("rejects manifest paths that escape kitDir or fail expectedKitDir", (t) => {
    const tempDir = makeTempDir("duckdb-kit-escape-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const outsideInclude = path.join(tempDir, "outside-include");
    const outsideProj = path.join(tempDir, "outside-proj");
    const outsideLicense = path.join(tempDir, "outside-license.txt");
    fs.mkdirSync(outsideInclude, { recursive: true });
    fs.mkdirSync(outsideProj, { recursive: true });
    fs.writeFileSync(path.join(outsideInclude, "duckdb.h"), "");
    fs.writeFileSync(path.join(outsideInclude, "duckdb.hpp"), "");
    fs.writeFileSync(path.join(outsideProj, "proj.db"), "SQLite format 3\0");
    fs.writeFileSync(outsideLicense, "MIT\n");

    const escapedIncludeKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-include"),
      overrideIncludeDir: outsideInclude,
    });
    assert.throws(
      () =>
        validateKit(escapedIncludeKit, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );

    const escapedProjKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-proj"),
      overrideProjData: outsideProj,
    });
    assert.throws(
      () =>
        validateKit(escapedProjKit, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );

    const escapedLicenseKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "escaped-license"),
      overrideLicensePath: outsideLicense,
    });
    assert.throws(
      () =>
        validateKit(escapedLicenseKit, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );

    const validKitDir = path.join(tempDir, "valid-kit");
    const validKit = makeFixtureKitDirectory({ rootDir: validKitDir });
    assert.throws(
      () =>
        validateKit(validKit, {
          expectedKitDir: path.join(tempDir, "other-kit-dir"),
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /kit directory|inside/i,
    );
  });

  it("rejects kit when GEOS is missing or defined inside duckdb, spatial, or gdal", (t) => {
    const tempDir = makeTempDir("duckdb-kit-geos-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const mergedGeosKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "merged-geos"),
      omitGeosFromLinkFlags: true,
    });

    assert.throws(
      () =>
        validateKit(mergedGeosKit, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /geos/i,
    );

    const separateArchiveKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "geos-in-forbidden"),
    });

    ["libduckdb_static.a", "libspatial_extension.a", "libgdal.a"].forEach(
      (archiveName) => {
        const symbolsWithMergedGeos = (archivePath) => {
          if (path.basename(archivePath) === archiveName) {
            return [...fakeInspectSymbols(archivePath), "_GEOSversion"];
          }
          return fakeInspectSymbols(archivePath);
        };

        assert.throws(
          () =>
            validateKit(separateArchiveKit, {
              inspectSymbols: symbolsWithMergedGeos,
              inspectGeosCapi: fakeInspectGeosCapi,
            }),
          /geos/i,
        );
      },
    );
  });
}

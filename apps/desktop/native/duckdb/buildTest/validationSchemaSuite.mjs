/**
 * Kit schema, extension class, and linkFlags validation unit tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { buildKit, validateKit } from "../build.mjs";
import {
  EXPECTED_GEOS_CAPI,
  FAKE_TOOLCHAIN,
  fakeInspectArchs,
  fakeInspectGeosCapi,
  fakeInspectSymbols,
  makeFakeBuildRunner,
  makeFixtureKitDirectory,
  makeMachOArchive,
  makeTempDir,
  makeTestInputs,
  REQUIRED_EXTENSIONS,
  VALID_TEST_SYMBOLS,
} from "./fixtures.mjs";

/**
 * Registers kit schema, extension class, and linkflags validation unit tests.
 * Called by `build.test.mjs`.
 */
export function registerValidationSchemaTests() {
  it("rejects changed archive bytes", async (t) => {
    const cacheDir = makeTempDir("duckdb-kit-changed-bytes-");
    t.after(() => {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const inputsOverride = makeTestInputs(cacheDir, {
      duckdb: {
        version: "1.5.5",
        bytes: Buffer.from("expected-duckdb-archive-bytes"),
        diskBytes: Buffer.from("tampered-duckdb-archive-bytes"),
      },
    });

    const changedInput = {
      target: "aarch64-apple-darwin",
      cacheDir,
      offline: true,
      inputsOverride,
      toolchainOverride: FAKE_TOOLCHAIN,
      inspectSymbols: fakeInspectSymbols,
      inspectGeosCapi: fakeInspectGeosCapi,
      buildRunner: makeFakeBuildRunner(),
    };

    await assert.rejects(buildKit(changedInput), /digest/i);
  });

  it("rejects unexpected extension or architecture", (t) => {
    const tempDir = makeTempDir("duckdb-kit-validate-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const withExcel = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "with-excel"),
      target: "aarch64-apple-darwin",
      extensions: [...REQUIRED_EXTENSIONS, "excel"],
    });

    const otherCpu = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "other-cpu"),
      target: "aarch64-apple-darwin",
      binaryTarget: "x86_64-apple-darwin",
    });

    assert.throws(
      () =>
        validateKit(withExcel, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /extension/i,
    );
    assert.throws(
      () =>
        validateKit(otherCpu, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /target/i,
    );
  });

  it("rejects kit when expected target disagrees with manifest target", (t) => {
    const tempDir = makeTempDir("duckdb-kit-expected-target-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const x64Kit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "x64-kit"),
      target: "x86_64-apple-darwin",
      binaryTarget: "x86_64-apple-darwin",
    });

    assert.throws(
      () =>
        validateKit(x64Kit, {
          expectedTarget: "aarch64-apple-darwin",
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /target/i,
    );
  });

  it("rejects unlisted or missing extension classes in loader symbols", (t) => {
    const tempDir = makeTempDir("duckdb-kit-ext-symbols-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const withoutSpatial = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "without-spatial"),
      extensions: ["core_functions", "icu", "json", "parquet"],
    });

    assert.throws(
      () =>
        validateKit(withoutSpatial, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /extension/i,
    );

    const hiddenUnlisted = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "hidden-unlisted"),
      extensions: REQUIRED_EXTENSIONS,
    });

    const symbolsWithUnlistedStatic = (archivePath) => {
      if (
        path.basename(archivePath) === "libduckdb_generated_extension_loader.a"
      ) {
        return [
          ...VALID_TEST_SYMBOLS["libduckdb_generated_extension_loader.a"],
          "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_23CustomUnlistedExtensionEEEvv",
        ];
      }
      return fakeInspectSymbols(archivePath);
    };

    assert.throws(
      () =>
        validateKit(hiddenUnlisted, {
          inspectSymbols: symbolsWithUnlistedStatic,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /extension/i,
    );

    const symbolsWithUnlistedLoad = (archivePath) => {
      if (
        path.basename(archivePath) === "libduckdb_generated_extension_loader.a"
      ) {
        return [
          ...VALID_TEST_SYMBOLS["libduckdb_generated_extension_loader.a"],
          "__ZN6duckdb18ArbitraryExtension4LoadERNS_15ExtensionLoaderE",
        ];
      }
      return fakeInspectSymbols(archivePath);
    };

    assert.throws(
      () =>
        validateKit(hiddenUnlisted, {
          inspectSymbols: symbolsWithUnlistedLoad,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /extension/i,
    );
  });

  it("rejects linkFlags with extra, missing, duplicate, reordered, framework, or invalid entries", (t) => {
    const tempDir = makeTempDir("duckdb-kit-linkflags-");
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const withExtraArchive = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "extra-archive"),
      extraArchives: ["libunexpected_extension.a"],
    });

    assert.throws(
      () =>
        validateKit(withExtraArchive, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /archive/i,
    );

    const withMissingArchive = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "missing-archive"),
      omitArchiveNames: ["libgdal.a"],
    });

    assert.throws(
      () =>
        validateKit(withMissingArchive, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /archive/i,
    );

    const baseKit = makeFixtureKitDirectory({
      rootDir: path.join(tempDir, "non-string-flag"),
    });
    const withDuplicateArchive = {
      ...baseKit,
      linkFlags: [
        ...baseKit.linkFlags,
        path.join(tempDir, "non-string-flag", "lib", "libz.a"),
      ],
    };

    assert.throws(
      () =>
        validateKit(withDuplicateArchive, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /duplicate|archive/i,
    );

    const withEmptyFlag = {
      ...baseKit,
      linkFlags: [...baseKit.linkFlags, ""],
    };

    assert.throws(
      () =>
        validateKit(withEmptyFlag, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /linkFlags/i,
    );

    const withFrameworkFlags = {
      ...baseKit,
      linkFlags: [
        ...baseKit.linkFlags.slice(0, -1),
        "-framework",
        "CoreFoundation",
        "-lc++",
      ],
    };
    assert.throws(
      () =>
        validateKit(withFrameworkFlags, {
          inspectSymbols: fakeInspectSymbols,
          inspectGeosCapi: fakeInspectGeosCapi,
        }),
      /linkFlags|unexpected/i,
    );

    const geosCIndex = baseKit.linkFlags.findIndex((flag) =>
      flag.endsWith("libgeos_c.a"),
    );
    const geosCppIndex = baseKit.linkFlags.findIndex((flag) =>
      flag.endsWith("libgeos.a"),
    );
    const reorderedFlags = [...baseKit.linkFlags];
    reorderedFlags[geosCIndex] = baseKit.linkFlags[geosCppIndex];
    reorderedFlags[geosCppIndex] = baseKit.linkFlags[geosCIndex];

    assert.throws(
      () =>
        validateKit(
          { ...baseKit, linkFlags: reorderedFlags },
          {
            inspectSymbols: fakeInspectSymbols,
            inspectGeosCapi: fakeInspectGeosCapi,
          },
        ),
      /order|linkFlags/i,
    );
  });
}

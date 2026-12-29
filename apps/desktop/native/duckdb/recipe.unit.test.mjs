/**
 * Unit tests for canonical native DuckDB recipe definitions, build environment
 * allowlisting, compiled-in prefix neutralization, vendored notice metadata,
 * and shared toolchain configuration helpers.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  FORBIDDEN_GEOS_HOST_ARCHIVES,
  getExpectedLicenseEntriesFromInputs,
  getRecipeSha256,
  KIT_STATIC_ARCHIVES,
  makeBuildEnvFromHost,
  makeCommonCmakeArgs,
  makeExpectedLinkFlagsFromKitRoot,
  makeGdalCmakeArgs,
  makeGeosCmakeArgs,
  makeSqliteConfigHeader,
  neutralizeBuiltInPrefixPaths,
  OGR_DISABLED_DRIVERS,
  OGR_ENABLED_DRIVERS,
  REQUIRED_SYSTEM_LIBS,
} from "./recipeHelpers.mjs";
import {
  getTargetConfigFromTarget,
  runCommand,
  runProcess,
  sha256Buffer,
  sha256File,
  sha512File,
  SUPPORTED_TARGETS,
} from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const INPUTS_PATH = path.join(MODULE_DIR, "inputs.json");

describe("native DuckDB recipe and toolchain helpers", () => {
  it("preserves libduckdb_static.a and drops unused Apple frameworks", () => {
    assert.equal(KIT_STATIC_ARCHIVES[0], "libduckdb_static.a");
    assert.deepEqual(FORBIDDEN_GEOS_HOST_ARCHIVES, [
      "libduckdb_static.a",
      "libspatial_extension.a",
      "libgdal.a",
    ]);
    assert.deepEqual(REQUIRED_SYSTEM_LIBS, ["-liconv", "-lc++"]);
    const flags = makeExpectedLinkFlagsFromKitRoot("/tmp/kit");
    assert.equal(flags.includes("-framework"), false);
    assert.equal(flags.includes("CoreFoundation"), false);
    assert.equal(flags.includes("SystemConfiguration"), false);
    assert.equal(
      flags[0],
      "/tmp/kit/lib/libduckdb_generated_extension_loader.a",
    );
    assert.deepEqual(flags.slice(-2), ["-liconv", "-lc++"]);
  });

  it("strips ambient compiler and linker variables from build env", () => {
    const env = makeBuildEnvFromHost("/tmp/deps", "15.0", {
      PATH: "/usr/bin:/bin",
      HOME: "/tmp/home",
      TMPDIR: "/tmp",
      LANG: "en_US.UTF-8",
      DEVELOPER_DIR: "/Library/Developer/CommandLineTools",
      CFLAGS: "-O0 -DPOISON",
      CXXFLAGS: "-DPOISON",
      LDFLAGS: "-L/opt/homebrew/lib",
      CPATH: "/opt/homebrew/include",
      LIBRARY_PATH: "/opt/homebrew/lib",
      CMAKE_PREFIX_PATH: "/opt/homebrew",
    });
    assert.equal(env.MACOSX_DEPLOYMENT_TARGET, "15.0");
    assert.equal(env.PKG_CONFIG_PATH, "/tmp/deps/lib/pkgconfig");
    assert.equal(env.PKG_CONFIG_LIBDIR, "/tmp/deps/lib/pkgconfig");
    assert.equal(env.PATH, "/usr/bin:/bin");
    assert.equal(env.HOME, "/tmp/home");
    assert.equal(env.TMPDIR, "/tmp");
    assert.equal(env.LANG, "en_US.UTF-8");
    assert.equal(env.DEVELOPER_DIR, "/Library/Developer/CommandLineTools");
    assert.equal(env.CFLAGS, undefined);
    assert.equal(env.CXXFLAGS, undefined);
    assert.equal(env.LDFLAGS, undefined);
    assert.equal(env.CPATH, undefined);
    assert.equal(env.LIBRARY_PATH, undefined);
    assert.equal(env.CMAKE_PREFIX_PATH, undefined);
  });

  it("disables GDAL XLSX and plugin autoload and adds prefix map flags", () => {
    assert.equal(OGR_ENABLED_DRIVERS.includes("XLSX"), false);
    assert.equal(OGR_ENABLED_DRIVERS.length, 41);
    assert.deepEqual(OGR_DISABLED_DRIVERS, ["XLSX"]);

    const common = makeCommonCmakeArgs({
      targetConfig: getTargetConfigFromTarget("aarch64-apple-darwin"),
      toolchain: {
        ccPath: "/usr/bin/clang",
        cxxPath: "/usr/bin/clang++",
        macosSdkPath: "/sdk",
        deploymentTarget: "15.0",
      },
      depsPrefix: "/tmp/work/deps-prefix",
      ninjaPath: "/usr/local/bin/ninja",
      buildOptions: { cmakeBuildType: "Release" },
      workDir: "/tmp/work",
    });
    assert.ok(
      common.includes(
        "-DCMAKE_C_FLAGS=-ffile-prefix-map=/tmp/work=/duckdb-kit",
      ),
    );
    assert.ok(
      common.includes(
        "-DCMAKE_CXX_FLAGS=-ffile-prefix-map=/tmp/work=/duckdb-kit",
      ),
    );

    const gdalArgs = makeGdalCmakeArgs({
      commonCmakeArgs: common,
      depsPrefix: "/tmp/work/deps-prefix",
      buildOptions: { spatialUseGeos: true, spatialUseNetwork: false },
    });
    assert.ok(gdalArgs.includes("-DOGR_ENABLE_DRIVER_XLSX=OFF"));
    assert.equal(gdalArgs.includes("-DOGR_ENABLE_DRIVER_XLSX=ON"), false);
    assert.ok(gdalArgs.includes("-DGDAL_AUTOLOAD_PLUGINS=OFF"));

    const geosArgs = makeGeosCmakeArgs({
      sourceDir: "/tmp/work/src/geos",
      buildDir: "/tmp/work/build/geos",
      targetConfig: getTargetConfigFromTarget("aarch64-apple-darwin"),
      toolchain: {
        ccPath: "/usr/bin/clang",
        cxxPath: "/usr/bin/clang++",
        macosSdkPath: "/sdk",
        deploymentTarget: "15.0",
      },
      installPrefix: "/tmp/work/deps-prefix",
      ninjaPath: "/usr/local/bin/ninja",
      workDir: "/tmp/work",
    });
    assert.ok(geosArgs.includes("-DBUILD_GEOSOP=OFF"));
    assert.ok(
      geosArgs.includes(
        "-DCMAKE_CXX_FLAGS=-ffile-prefix-map=/tmp/work=/duckdb-kit",
      ),
    );
  });

  it("neutralizes compiled-in PROJ_DATA, GDAL_PREFIX, INST_DATA, and SYSCONFDIR macros without altering install prefix", (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-prefix-test-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const projDir = path.join(tmp, "proj");
    const gdalDir = path.join(tmp, "gdal");
    fs.mkdirSync(path.join(projDir, "src"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "cmake", "template"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "gcore"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "port"), { recursive: true });

    fs.writeFileSync(
      path.join(projDir, "src", "lib_proj.cmake"),
      'add_definitions(-DPROJ_DATA="${PROJ_DATA_PATH}")\n',
    );
    fs.writeFileSync(
      path.join(gdalDir, "cmake", "template", "cpl_config.h.in"),
      '#cmakedefine GDAL_PREFIX "@GDAL_PREFIX@"\n',
    );
    fs.writeFileSync(
      path.join(gdalDir, "gcore", "CMakeLists.txt"),
      'PROPERTY COMPILE_DEFINITIONS INST_DATA="${INST_DATA_PATH}" INSTALL_PLUGIN_FULL_DIR="${INSTALL_PLUGIN_FULL_DIR}")\n',
    );
    fs.writeFileSync(
      path.join(gdalDir, "port", "CMakeLists.txt"),
      [
        'target_compile_definitions(cpl PRIVATE INST_DATA="${INST_DATA_PATH}")',
        '    target_compile_definitions(cpl PRIVATE SYSCONFDIR="${CMAKE_INSTALL_FULL_SYSCONFDIR}")',
        "",
      ].join("\n"),
    );

    neutralizeBuiltInPrefixPaths({ proj: projDir, gdal: gdalDir });

    assert.match(
      fs.readFileSync(path.join(projDir, "src", "lib_proj.cmake"), "utf8"),
      /-DPROJ_DATA="\/duckdb-kit\/share\/proj"/,
    );
    assert.match(
      fs.readFileSync(
        path.join(gdalDir, "cmake", "template", "cpl_config.h.in"),
        "utf8",
      ),
      /#define GDAL_PREFIX "\/duckdb-kit"/,
    );
    const gcore = fs.readFileSync(
      path.join(gdalDir, "gcore", "CMakeLists.txt"),
      "utf8",
    );
    assert.match(gcore, /INST_DATA="\/duckdb-kit\/share\/gdal"/);
    assert.match(
      gcore,
      /INSTALL_PLUGIN_FULL_DIR="\/duckdb-kit\/lib\/gdalplugins"/,
    );
    const portCmake = fs.readFileSync(
      path.join(gdalDir, "port", "CMakeLists.txt"),
      "utf8",
    );
    assert.match(portCmake, /INST_DATA="\/duckdb-kit\/share\/gdal"/);
    assert.match(portCmake, /SYSCONFDIR="\/duckdb-kit\/etc"/);
  });

  it("throws when neutralizeBuiltInPrefixPaths encounters missing expected patterns", (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-prefix-missing-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const projDir = path.join(tmp, "proj");
    const gdalDir = path.join(tmp, "gdal");
    fs.mkdirSync(path.join(projDir, "src"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "cmake", "template"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "gcore"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "port"), { recursive: true });

    fs.writeFileSync(
      path.join(projDir, "src", "lib_proj.cmake"),
      "# unexpected content\n",
    );
    fs.writeFileSync(
      path.join(gdalDir, "cmake", "template", "cpl_config.h.in"),
      '#cmakedefine GDAL_PREFIX "@GDAL_PREFIX@"\n',
    );
    fs.writeFileSync(
      path.join(gdalDir, "gcore", "CMakeLists.txt"),
      'PROPERTY COMPILE_DEFINITIONS INST_DATA="${INST_DATA_PATH}" INSTALL_PLUGIN_FULL_DIR="${INSTALL_PLUGIN_FULL_DIR}")\n',
    );
    fs.writeFileSync(
      path.join(gdalDir, "port", "CMakeLists.txt"),
      'target_compile_definitions(cpl PRIVATE INST_DATA="${INST_DATA_PATH}")\n',
    );

    assert.throws(() => {
      neutralizeBuiltInPrefixPaths({ proj: projDir, gdal: gdalDir });
    }, /PROJ_DATA/);

    fs.writeFileSync(
      path.join(projDir, "src", "lib_proj.cmake"),
      'add_definitions(-DPROJ_DATA="${PROJ_DATA_PATH}")\n',
    );
    assert.throws(() => {
      neutralizeBuiltInPrefixPaths({ proj: projDir, gdal: gdalDir });
    }, /SYSCONFDIR/);
  });

  it("pins GEOS 3.14.2dev identity and lists every linked vendored notice", () => {
    const inputs = JSON.parse(fs.readFileSync(INPUTS_PATH, "utf8"));
    const geos = inputs.sources.find((entry) => entry.name === "geos");
    assert.equal(geos.version, "3.14.2dev");
    assert.equal(geos.capiVersion, "3.14.2dev-CAPI-1.20.5");
    assert.equal(geos.portVersion, "3.14.1");

    const expectedLicenses = getExpectedLicenseEntriesFromInputs(inputs);
    const names = expectedLicenses.map((entry) => entry.name);
    [
      "duckdb",
      "duckdb-spatial",
      "geos",
      "gdal",
      "proj",
      "sqlite3",
      "expat",
      "zlib",
      "duckdb/icu",
      "duckdb/thrift",
      "duckdb/parquet-format",
      "duckdb/re2",
      "duckdb/zstd",
      "duckdb/mbedtls",
      "duckdb/libpg_query",
      "duckdb/snappy",
      "duckdb/lz4",
      "duckdb/brotli",
      "duckdb/fmt",
      "duckdb/utf8proc",
      "duckdb/tdigest",
      "duckdb/tdigest-notices",
      "duckdb-spatial/yyjson",
      "duckdb-spatial/shapelib",
      "duckdb-spatial/protozero",
      "geos/ryu",
      "geos/ryu-apache2",
      "proj/nlohmann-json",
    ].forEach((requiredName) => {
      assert.ok(
        names.includes(requiredName),
        `Missing notice entry: ${requiredName}`,
      );
    });

    const mbedtls = expectedLicenses.find(
      (entry) => entry.name === "duckdb/mbedtls",
    );
    assert.equal(mbedtls.license, "Apache-2.0");

    // Verify committed repo notices exist and are non-empty.
    expectedLicenses
      .filter((entry) => entry.repoLicenseFile)
      .forEach((entry) => {
        const fullPath = path.join(MODULE_DIR, entry.repoLicenseFile);
        assert.ok(
          fs.existsSync(fullPath),
          `Missing repo notice file: ${entry.repoLicenseFile}`,
        );
        assert.ok(fs.statSync(fullPath).size > 50);
      });

    // Verify sourceRelativePath entries against local pinned tarballs.
    const sourcesDir = path.resolve(
      MODULE_DIR,
      "../../../..",
      ".temp",
      "desktop-duckdb",
      "sources",
    );
    if (fs.existsSync(sourcesDir)) {
      const filesBySource = new Map();
      inputs.sources.forEach((source) => {
        const archivePath = path.join(sourcesDir, source.filename);
        if (fs.existsSync(archivePath)) {
          const listing = execFileSync("tar", ["-tzf", archivePath], {
            encoding: "utf8",
            maxBuffer: 64 * 1024 * 1024,
          })
            .split("\n")
            .map((line) => line.replace(/^[^/]+\//, ""));
          filesBySource.set(source.name, new Set(listing));
        }
      });
      expectedLicenses
        .filter((entry) => entry.sourceRelativePath)
        .forEach((entry) => {
          const set = filesBySource.get(entry.sourceName);
          if (set) {
            assert.ok(
              set.has(entry.sourceRelativePath),
              `Missing '${entry.sourceRelativePath}' in ${entry.sourceName} archive`,
            );
          }
        });
    }

    assert.match(getRecipeSha256(), /^[0-9a-f]{64}$/);
    assert.deepEqual(SUPPORTED_TARGETS, [
      "aarch64-apple-darwin",
      "x86_64-apple-darwin",
    ]);
  });

  it("computes hashes, validates targets, and runs subprocess helpers", async (t) => {
    const tmp = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-toolchain-test-"),
    );
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const samplePath = path.join(tmp, "sample.txt");
    fs.writeFileSync(samplePath, "duckdb-kit\n", "utf8");
    assert.equal(
      sha256File(samplePath),
      sha256Buffer(Buffer.from("duckdb-kit\n", "utf8")),
    );
    assert.match(sha512File(samplePath), /^[0-9a-f]{128}$/);

    assert.throws(() => {
      getTargetConfigFromTarget("unsupported-target");
    }, /Unsupported target/);

    assert.match(makeSqliteConfigHeader(), /SQLITE_ENABLE_RTREE 1/);

    const ok = await runCommand(process.execPath, ["-e", "console.log('ok')"]);
    assert.equal(ok.stdout.trim(), "ok");

    const fail = await runProcess(process.execPath, ["-e", "process.exit(7)"]);
    assert.equal(fail.exitCode, 7);
    assert.ok(fail.durationMs >= 0);

    await assert.rejects(async () => {
      await runCommand(process.execPath, ["-e", "process.exit(3)"], {
        logPrefix: "sample-cmd",
      });
    }, /sample-cmd failed with exit code 3/);
  });
});

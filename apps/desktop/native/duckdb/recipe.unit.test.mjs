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
  writePrefixMapCmakeFile,
} from "./recipeHelpers.mjs";
import {
  detectToolchain,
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
      common.includes("-DCMAKE_PROJECT_INCLUDE=/tmp/work/prefix-map.cmake"),
    );
    assert.equal(
      common.some(
        (arg) =>
          arg.startsWith("-DCMAKE_C_FLAGS=") ||
          arg.startsWith("-DCMAKE_CXX_FLAGS="),
      ),
      false,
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
      geosArgs.includes("-DCMAKE_PROJECT_INCLUDE=/tmp/work/prefix-map.cmake"),
    );
    assert.equal(
      geosArgs.some(
        (arg) =>
          arg.startsWith("-DCMAKE_C_FLAGS=") ||
          arg.startsWith("-DCMAKE_CXX_FLAGS="),
      ),
      false,
    );
  });

  it("hashes buildNativeKit.mjs and repo notice files in getRecipeSha256 while ignoring build.mjs CLI edits", (t) => {
    const copyDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-recipe-hash-"),
    );
    t.after(() => {
      fs.rmSync(copyDir, { recursive: true, force: true });
    });

    [
      "recipeHelpers.mjs",
      "buildNativeKit.mjs",
      "inputs.json",
      "build.mjs",
    ].forEach((fileName) => {
      fs.copyFileSync(
        path.join(MODULE_DIR, fileName),
        path.join(copyDir, fileName),
      );
    });
    fs.cpSync(
      path.join(MODULE_DIR, "licenses"),
      path.join(copyDir, "licenses"),
      { recursive: true },
    );

    const inputs = JSON.parse(
      fs.readFileSync(path.join(copyDir, "inputs.json"), "utf8"),
    );
    const baseline = getRecipeSha256(inputs, copyDir);
    assert.match(baseline, /^[0-9a-f]{64}$/);

    const copiedNativeKitPath = path.join(copyDir, "buildNativeKit.mjs");
    const originalNativeKit = fs.readFileSync(copiedNativeKitPath, "utf8");

    assert.ok(originalNativeKit.includes("-DENABLE_CURL=OFF"));
    fs.writeFileSync(
      copiedNativeKitPath,
      originalNativeKit.replace("-DENABLE_CURL=OFF", "-DENABLE_CURL=ON"),
      "utf8",
    );
    assert.notEqual(getRecipeSha256(inputs, copyDir), baseline);

    assert.ok(
      originalNativeKit.includes('__has_include("absl/strings/string_view.h")'),
    );
    fs.writeFileSync(
      copiedNativeKitPath,
      originalNativeKit.replace(
        '__has_include("absl/strings/string_view.h")',
        '__has_include("absl/strings/other_view.h")',
      ),
      "utf8",
    );
    assert.notEqual(getRecipeSha256(inputs, copyDir), baseline);

    fs.writeFileSync(copiedNativeKitPath, originalNativeKit, "utf8");
    assert.equal(getRecipeSha256(inputs, copyDir), baseline);

    const protozeroPath = path.join(copyDir, "licenses", "protozero.txt");
    const originalNotice = fs.readFileSync(protozeroPath, "utf8");
    fs.writeFileSync(protozeroPath, `${originalNotice} `, "utf8");
    assert.notEqual(getRecipeSha256(inputs, copyDir), baseline);

    fs.writeFileSync(protozeroPath, originalNotice, "utf8");
    assert.equal(getRecipeSha256(inputs, copyDir), baseline);

    const copiedBuildPath = path.join(copyDir, "build.mjs");
    const originalBuild = fs.readFileSync(copiedBuildPath, "utf8");
    fs.writeFileSync(
      copiedBuildPath,
      originalBuild.replace("Clean build (arm64):", "Clean build (apple):"),
      "utf8",
    );
    assert.equal(getRecipeSha256(inputs, copyDir), baseline);
  });

  it("compiles C and C++ targets in a spaced work directory with intact prefix mapping", async (t) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-spaced-prefix-"));
    t.after(() => {
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    const workDir = path.join(tmp, "Build Disk", "work dir");
    const srcDir = path.join(workDir, "src");
    const buildDir = path.join(workDir, "build");
    const depsPrefix = path.join(workDir, "deps-prefix");
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(depsPrefix, { recursive: true });

    fs.writeFileSync(
      path.join(srcDir, "CMakeLists.txt"),
      [
        "cmake_minimum_required(VERSION 3.16)",
        "project(PrefixCheck LANGUAGES C CXX)",
        "add_library(prefix_check STATIC a.c b.cpp)",
        "",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(srcDir, "a.c"),
      "const char *prefix_check_c_file(void) { return __FILE__; }\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(srcDir, "b.cpp"),
      'extern "C" const char *prefix_check_cpp_file() { return __FILE__; }\n',
      "utf8",
    );

    const prefixMapCmakePath = writePrefixMapCmakeFile(workDir);
    assert.equal(prefixMapCmakePath, path.join(workDir, "prefix-map.cmake"));
    assert.ok(fs.existsSync(prefixMapCmakePath));

    const toolchain = detectToolchain("15.0");
    const ninjaPath = execFileSync("which", ["ninja"], {
      encoding: "utf8",
    }).trim();
    const targetConfig = getTargetConfigFromTarget(
      process.arch === "arm64" ? "aarch64-apple-darwin" : "x86_64-apple-darwin",
    );

    const commonArgs = makeCommonCmakeArgs({
      targetConfig,
      toolchain,
      depsPrefix,
      ninjaPath,
      buildOptions: { cmakeBuildType: "Release" },
      workDir,
      prefixMapCmakePath,
    });
    assert.ok(
      commonArgs.includes(`-DCMAKE_PROJECT_INCLUDE=${prefixMapCmakePath}`),
    );

    const geosArgs = makeGeosCmakeArgs({
      sourceDir: srcDir,
      buildDir,
      targetConfig,
      toolchain,
      installPrefix: depsPrefix,
      ninjaPath,
      workDir,
      prefixMapCmakePath,
    });
    assert.ok(
      geosArgs.includes(`-DCMAKE_PROJECT_INCLUDE=${prefixMapCmakePath}`),
    );

    const env = makeBuildEnvFromHost(depsPrefix, toolchain.deploymentTarget);
    await runCommand("cmake", ["-S", srcDir, "-B", buildDir, ...commonArgs], {
      env,
      logPrefix: "cmake configure spaced prefix check",
    });

    const buildNinja = fs.readFileSync(
      path.join(buildDir, "build.ninja"),
      "utf8",
    );
    assert.match(
      buildNinja,
      /(['"])-ffile-prefix-map=[^\n]*Build Disk\/work dir=\/duckdb-kit\1/,
    );

    await runCommand("cmake", ["--build", buildDir], {
      env,
      logPrefix: "cmake build spaced prefix check",
    });

    const archivePath = path.join(buildDir, "libprefix_check.a");
    assert.ok(fs.existsSync(archivePath));
    const archiveStrings = execFileSync("strings", ["-a", archivePath], {
      encoding: "utf8",
    });
    assert.match(archiveStrings, /\/duckdb-kit\/src\/a\.c/);
    assert.match(archiveStrings, /\/duckdb-kit\/src\/b\.cpp/);
    assert.equal(archiveStrings.includes("Build Disk"), false);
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
    assert.equal(expectedLicenses.length, 62);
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
      "duckdb/alp",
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
      "duckdb/embedded-code",
      "duckdb-spatial/yyjson",
      "duckdb-spatial/shapelib",
      "duckdb-spatial/protozero",
      "geos/ryu",
      "geos/ryu-apache2",
      "geos/nlohmann-json",
      "proj/nlohmann-json",
      "proj/lrucache11",
      "proj/geodesic",
      "proj/dropbox-nn",
      "proj/patterson",
      "gdal/json-c",
      "gdal/pmtiles",
      "gdal/fast_float",
      "gdal/libtiff",
      "gdal/libgeotiff",
      "gdal/libopencad",
      "gdal/mitab",
      "gdal/cpl-sha256",
      "gdal/shapelib",
      "gdal/libjpeg12",
      "gdal/avce00",
      "gdal/cpl-recode",
      "gdal/embedded-code",
    ].forEach((requiredName) => {
      assert.ok(
        names.includes(requiredName),
        `Missing notice entry: ${requiredName}`,
      );
    });

    const entryByName = new Map(
      expectedLicenses.map((entry) => [entry.name, entry]),
    );
    assert.equal(
      entryByName.get("gdal/libtiff")?.license,
      "libtiff AND BSD-4-Clause AND MIT",
    );
    assert.equal(
      entryByName.get("duckdb/embedded-code")?.license,
      "PostgreSQL AND BSD-3-Clause AND MIT AND Apache-2.0 AND LicenseRef-Lucent",
    );
    assert.equal(
      entryByName.get("duckdb/embedded-code")?.version,
      "vendored@duckdb/d8cdaa33fda8",
    );
    assert.equal(
      entryByName.get("gdal/embedded-code")?.license,
      "MIT AND LicenseRef-3i",
    );
    assert.equal(
      entryByName.get("gdal/embedded-code")?.version,
      "vendored@gdal/v3.8.5",
    );

    const committedNoticePhrases = [
      {
        relPath: "licenses/libtiff.txt",
        phrases: [
          "duplicated in all such forms",
          "Pixar",
          "Greg Ward Larson",
          "Frank D. Cringle",
          "Even Rouault",
          "Permission is hereby granted",
        ],
      },
      {
        relPath: "licenses/mitab.txt",
        phrases: [
          "Daniel Morissette",
          "Stephane Villeneuve",
          "Frank Warmerdam",
          "Even Rouault",
        ],
      },
      {
        relPath: "licenses/gdal-embedded.txt",
        phrases: ["name of 3i", "Joshua J Baker"],
      },
      {
        relPath: "licenses/duckdb-embedded.txt",
        phrases: [
          "PostgreSQL Global Development Group",
          "Regents of the University of California",
          "Salvatore Sanfilippo",
          "Redis Labs",
          "Lucent Technologies",
          "salesforce.com, inc.",
          "Martin Ankerl",
          "Yuta Mori",
          "Apache Software Foundation",
        ],
      },
    ];
    committedNoticePhrases.forEach(({ relPath, phrases }) => {
      const fullPath = path.join(MODULE_DIR, relPath);
      assert.ok(
        fs.existsSync(fullPath),
        `Committed notice file missing: ${relPath}`,
      );
      const content = fs.readFileSync(fullPath, "utf8");
      phrases.forEach((phrase) => {
        assert.ok(
          content.includes(phrase),
          `Expected phrase '${phrase}' in ${relPath}`,
        );
      });
    });
    const expectedUpstreamVersions = {
      "duckdb/icu": "66.1",
      "duckdb/fmt": "6.1.2",
      "duckdb/zstd": "1.5.6",
      "duckdb/brotli": "1.1.0",
      "duckdb/lz4": "1.9.4",
      "duckdb/mbedtls": "3.6.4",
      "duckdb/miniz": "10.0.3",
      "duckdb/utf8proc": "2.9.0",
      "duckdb/httplib": "0.27.0",
      "duckdb/yyjson": "0.9.0",
      "duckdb/snappy": "1.2.1 (clang) / 1.1.7",
      "duckdb/fsst": "20190218",
      "duckdb-spatial/yyjson": "0.6.0",
      "duckdb-spatial/protozero": "1.7.1",
      "geos/nlohmann-json": "3.11.3",
      "proj/nlohmann-json": "3.9.1",
      "proj/geodesic": "2.0.0",
      "gdal/libtiff": "4.6.0",
      "gdal/libgeotiff": "1.7.1",
      "gdal/json-c": "0.15.0",
      "gdal/libopencad": "0.3.4",
      "gdal/fast_float": "fe571b1da7f9",
      "gdal/libjpeg12": "6b",
    };
    Object.entries(expectedUpstreamVersions).forEach(([name, version]) => {
      assert.equal(
        entryByName.get(name)?.version,
        version,
        `Unexpected version for ${name}`,
      );
    });

    const sourceVersionByName = new Map(
      inputs.sources.map((source) => [source.name, source.version]),
    );
    expectedLicenses
      .filter((entry) => entry.name.includes("/"))
      .forEach((entry) => {
        const parentVersion = sourceVersionByName.get(entry.sourceName);
        assert.notEqual(
          entry.version,
          parentVersion,
          `Vendored notice ${entry.name} must not inherit parent version ${parentVersion}`,
        );
        if (!Object.hasOwn(expectedUpstreamVersions, entry.name)) {
          assert.match(
            entry.version,
            /^vendored@/,
            `Unversioned snapshot ${entry.name} must use vendored@ prefix`,
          );
        }
      });

    assert.throws(() => {
      getExpectedLicenseEntriesFromInputs({
        sources: [
          {
            name: "duckdb",
            version: "1.5.5",
            license: "MIT",
            licenseFile: "LICENSE",
            vendoredNotices: [
              {
                id: "fmt",
                license: "MIT",
                sourceRelativePath: "third_party/fmt/LICENSE",
              },
            ],
          },
        ],
      });
    }, /version/i);

    assert.throws(() => {
      getExpectedLicenseEntriesFromInputs({
        sources: [
          {
            name: "duckdb",
            version: "1.5.5",
            license: "MIT",
            licenseFile: "LICENSE",
            vendoredNotices: [
              {
                id: "fmt",
                version: "1.5.5",
                license: "MIT",
                sourceRelativePath: "third_party/fmt/LICENSE",
              },
            ],
          },
        ],
      });
    }, /parent version|version/i);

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

/**
 * Unit tests for canonical native DuckDB recipe definitions, build environment
 * allowlisting, compiled-in prefix neutralization, vendored notice metadata,
 * and shared toolchain configuration helpers.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  getRecipeSha256,
  KIT_STATIC_ARCHIVES,
  makeBuildEnvFromHost,
  makeCommonCmakeArgs,
  makeExpectedLinkFlagsFromKitRoot,
  makeGdalCmakeArgs,
  makeGeosCmakeArgs,
} from "./recipeHelpers.mjs";
import { registerLicenseNoticeTests } from "./recipeHelpersTest/licenseNoticesSuite.mjs";
import { registerPrefixAndToolchainTests } from "./recipeHelpersTest/prefixAndToolchainSuite.mjs";
import { getTargetConfigFromTarget } from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

describe("native DuckDB recipe and toolchain helpers", () => {
  it("preserves libduckdb_static.a and drops unused Apple frameworks", () => {
    assert.equal(KIT_STATIC_ARCHIVES[0], "libduckdb_static.a");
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

  it("hashes buildNativeKit submodules and repo notice files in getRecipeSha256 while ignoring build CLI edits", (t) => {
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
    ["recipeHelpers", "buildNativeKit", "kitBuild", "licenses"].forEach(
      (dirName) => {
        fs.cpSync(path.join(MODULE_DIR, dirName), path.join(copyDir, dirName), {
          recursive: true,
        });
      },
    );

    const inputs = JSON.parse(
      fs.readFileSync(path.join(copyDir, "inputs.json"), "utf8"),
    );
    const baseline = getRecipeSha256(inputs, copyDir);
    assert.match(baseline, /^[0-9a-f]{64}$/);

    const depBuildsPath = path.join(
      copyDir,
      "buildNativeKit",
      "dependencyBuilds.mjs",
    );
    const originalDepBuilds = fs.readFileSync(depBuildsPath, "utf8");

    assert.ok(originalDepBuilds.includes("-DENABLE_CURL=OFF"));
    fs.writeFileSync(
      depBuildsPath,
      originalDepBuilds.replace("-DENABLE_CURL=OFF", "-DENABLE_CURL=ON"),
      "utf8",
    );
    assert.notEqual(getRecipeSha256(inputs, copyDir), baseline);

    assert.ok(
      originalDepBuilds.includes('__has_include("absl/strings/string_view.h")'),
    );
    fs.writeFileSync(
      depBuildsPath,
      originalDepBuilds.replace(
        '__has_include("absl/strings/string_view.h")',
        '__has_include("absl/strings/other_view.h")',
      ),
      "utf8",
    );
    assert.notEqual(getRecipeSha256(inputs, copyDir), baseline);

    fs.writeFileSync(depBuildsPath, originalDepBuilds, "utf8");
    assert.equal(getRecipeSha256(inputs, copyDir), baseline);

    const protozeroPath = path.join(copyDir, "licenses", "protozero.txt");
    const originalNotice = fs.readFileSync(protozeroPath, "utf8");
    fs.writeFileSync(protozeroPath, `${originalNotice} `, "utf8");
    assert.notEqual(getRecipeSha256(inputs, copyDir), baseline);

    fs.writeFileSync(protozeroPath, originalNotice, "utf8");
    assert.equal(getRecipeSha256(inputs, copyDir), baseline);

    const copiedCliPath = path.join(copyDir, "kitBuild", "cli.mjs");
    const originalCli = fs.readFileSync(copiedCliPath, "utf8");
    fs.writeFileSync(
      copiedCliPath,
      originalCli.replace("Clean build (arm64):", "Clean build (apple):"),
      "utf8",
    );
    assert.equal(getRecipeSha256(inputs, copyDir), baseline);
  });

  registerPrefixAndToolchainTests();
  registerLicenseNoticeTests();
});

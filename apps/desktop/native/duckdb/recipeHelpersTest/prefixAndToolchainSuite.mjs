/**
 * Unit tests for spaced prefix-map compilation, prefix neutralization, and
 * low-level toolchain helpers.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import {
  makeBuildEnvFromHost,
  makeCommonCmakeArgs,
  makeGeosCmakeArgs,
  makeSqliteConfigHeader,
  neutralizeBuiltInPrefixPaths,
  writePrefixMapCmakeFile,
} from "../recipeHelpers.mjs";
import {
  detectToolchain,
  getTargetConfigFromTarget,
  runCommand,
  runProcess,
  sha256Buffer,
  sha256File,
  sha512File,
} from "../toolchainHelpers.mjs";

/**
 * Registers prefix-map, prefix-neutralization, and toolchain helper unit
 * tests. Called by `recipeHelpers.test.mjs`.
 */
export function registerPrefixAndToolchainTests() {
  it("compiles C and C++ targets in a spaced work directory with intact prefix mapping", async (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-spaced-prefix-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const workDir = path.join(tempDir, "Build Disk", "work dir");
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-prefix-test-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const projDir = path.join(tempDir, "proj");
    const gdalDir = path.join(tempDir, "gdal");
    fs.mkdirSync(path.join(projDir, "src"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "cmake", "template"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "gcore"), { recursive: true });
    fs.mkdirSync(path.join(gdalDir, "port"), { recursive: true });

    fs.writeFileSync(
      path.join(projDir, "src", "lib_proj.cmake"),
      [
        'set(CMAKE_INSTALL_PREFIX "/tmp/custom-deps-prefix")',
        'add_definitions(-DPROJ_DATA="${PROJ_DATA_PATH}")',
        "",
      ].join("\n"),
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

    const libProjCmake = fs.readFileSync(
      path.join(projDir, "src", "lib_proj.cmake"),
      "utf8",
    );
    assert.match(libProjCmake, /-DPROJ_DATA="\/duckdb-kit\/share\/proj"/);
    assert.match(
      libProjCmake,
      /set\(CMAKE_INSTALL_PREFIX "\/tmp\/custom-deps-prefix"\)/,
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
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-prefix-missing-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const projDir = path.join(tempDir, "proj");
    const gdalDir = path.join(tempDir, "gdal");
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

  it("matches buffer SHA-256 and returns 128-hex SHA-512 for files", (t) => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "duckdb-toolchain-hash-"),
    );
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const samplePath = path.join(tempDir, "sample.txt");
    fs.writeFileSync(samplePath, "duckdb-kit\n", "utf8");
    assert.equal(
      sha256File(samplePath),
      sha256Buffer(Buffer.from("duckdb-kit\n", "utf8")),
    );
    assert.match(sha512File(samplePath), /^[0-9a-f]{128}$/);
  });

  it("rejects unsupported targets in getTargetConfigFromTarget", () => {
    assert.throws(() => {
      getTargetConfigFromTarget("unsupported-target");
    }, /Unsupported target/);
  });

  it("enables SQLITE_ENABLE_RTREE in makeSqliteConfigHeader", () => {
    assert.match(makeSqliteConfigHeader(), /SQLITE_ENABLE_RTREE 1/);
  });

  it("returns stdout and exitCode in runProcess and rejects nonzero exit in runCommand", async () => {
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
}

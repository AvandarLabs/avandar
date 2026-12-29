import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compileProbe,
  runSandboxedProbe,
  signAndInspectProbe,
} from "./probeRunnerHelpers.mjs";
import {
  GDAL_PATCHES,
  getExpectedLicenseEntriesFromInputs,
  KIT_STATIC_ARCHIVES,
  makeBuildEnvFromHost,
  makeCommonCmakeArgs,
  makeExpectedLinkFlagsFromKitRoot,
  makeGdalCmakeArgs,
  makeGeosCmakeArgs,
  makeSqliteConfigHeader,
  neutralizeBuiltInPrefixPaths,
  PROJ_PATCHES,
  SQLITE_PUBLIC_DOMAIN_NOTICE,
  writePrefixMapCmakeFile,
} from "./recipeHelpers.mjs";
import { runCommand } from "./toolchainHelpers.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

async function _extractTarball(archivePath, destinationDir) {
  fs.mkdirSync(destinationDir, { recursive: true });
  await runCommand("tar", ["-xzf", archivePath, "-C", destinationDir], {
    logPrefix: `tar ${path.basename(archivePath)}`,
  });
  const entries = fs
    .readdirSync(destinationDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory());
  if (entries.length === 1) {
    return path.join(destinationDir, entries[0].name);
  }
  return destinationDir;
}

async function _applyPatchFile(sourceDir, patchPath) {
  await runCommand("patch", ["-p1", "-N", "-i", patchPath], {
    cwd: sourceDir,
    logPrefix: `patch ${path.basename(patchPath)}`,
  });
}

async function _cmakeConfigureBuildInstall(options) {
  const {
    name,
    sourceDir,
    buildDir,
    cmakeArgs,
    configureArgs,
    env,
    jobs,
    targets,
  } = options;
  process.stderr.write(`[duckdb-kit] Building ${name}...\n`);
  const fullConfigureArgs = configureArgs ?? [
    "-S",
    sourceDir,
    "-B",
    buildDir,
    ...cmakeArgs,
  ];
  await runCommand("cmake", fullConfigureArgs, {
    env,
    logPrefix: `cmake configure ${name}`,
  });

  const buildCommandArgs = ["--build", buildDir, "--parallel", String(jobs)];
  if (targets && targets.length > 0) {
    buildCommandArgs.push("--target", ...targets);
  }
  await runCommand("cmake", buildCommandArgs, {
    env,
    logPrefix: `cmake build ${name}`,
  });

  if (!targets || targets.length === 0) {
    await runCommand("cmake", ["--install", buildDir], {
      env,
      logPrefix: `cmake install ${name}`,
    });
  }
}

function _removeDylibsInDir(libDir) {
  if (!fs.existsSync(libDir)) {
    return;
  }
  fs.readdirSync(libDir)
    .filter((fileName) => fileName.includes(".dylib"))
    .forEach((fileName) => {
      fs.rmSync(path.join(libDir, fileName), { force: true });
    });
}

function _stageKitLicenses(inputs, extracted, stagingDir) {
  const expectedEntries = getExpectedLicenseEntriesFromInputs(inputs);
  return expectedEntries.map((entry) => {
    const destination = path.join(stagingDir, entry.relativePath);
    fs.mkdirSync(path.dirname(destination), { recursive: true });

    if (entry.repoLicenseFile) {
      const repoPath = path.join(MODULE_DIR, entry.repoLicenseFile);
      if (!fs.existsSync(repoPath)) {
        throw new Error(
          `Expected repo notice file not found for '${entry.name}': ${repoPath}`,
        );
      }
      fs.copyFileSync(repoPath, destination);
    } else if (entry.sourceRelativePath) {
      const upstreamPath = path.join(
        extracted[entry.sourceName],
        entry.sourceRelativePath,
      );
      if (!fs.existsSync(upstreamPath)) {
        throw new Error(
          `Expected license file not found for '${entry.name}': ${upstreamPath}`,
        );
      }
      fs.copyFileSync(upstreamPath, destination);
    } else if (entry.sourceName === "sqlite3") {
      fs.writeFileSync(destination, SQLITE_PUBLIC_DOMAIN_NOTICE, "utf8");
    } else {
      throw new Error(
        `No license source defined for '${entry.name}' in inputs manifest`,
      );
    }

    if (fs.statSync(destination).size <= 0) {
      throw new Error(
        `Staged license notice for '${entry.name}' is empty: ${destination}`,
      );
    }

    return {
      name: entry.name,
      version: entry.version,
      license: entry.license,
      path: destination,
    };
  });
}

async function _runBuildTimeSandboxedProbe(options) {
  const { target, targetConfig, toolchain, stagingDir, workDir, inputs } =
    options;
  const probeDir = path.join(workDir, "probe");
  fs.mkdirSync(probeDir, { recursive: true });
  const probeBinaryPath = path.join(probeDir, "probe");

  const stagedProbeKit = {
    target,
    includeDir: path.join(stagingDir, "include"),
    library: path.join(stagingDir, "lib", KIT_STATIC_ARCHIVES[0]),
    linkFlags: makeExpectedLinkFlagsFromKitRoot(stagingDir),
    sdk: {
      deploymentTarget: toolchain.deploymentTarget,
    },
  };

  process.stderr.write(
    `[duckdb-kit] Compiling and signing sandboxed probe for ${targetConfig.osxArch}...\n`,
  );
  const compiled = await compileProbe(stagedProbeKit, {
    outputPath: probeBinaryPath,
  });
  if (compiled.nonSystemDylibs.length > 0) {
    throw new Error(
      `Probe binary links non-system dynamic libraries: ${compiled.nonSystemDylibs.join(", ")}`,
    );
  }
  if (compiled.minos !== toolchain.deploymentTarget) {
    throw new Error(
      `Probe deployment target mismatch: expected ${toolchain.deploymentTarget}, got ${compiled.minos || "none"}`,
    );
  }
  if (
    compiled.archs.length !== 1 ||
    compiled.archs[0] !== targetConfig.lipoArch
  ) {
    throw new Error(
      `Probe architecture mismatch: expected ${targetConfig.lipoArch}, got ${compiled.archs.join(" ")}`,
    );
  }

  const signInfo = await signAndInspectProbe(probeBinaryPath);
  if (
    !signInfo.signed ||
    !signInfo.strictlyVerified ||
    !signInfo.hasHardenedRuntime ||
    signInfo.validationDisabled
  ) {
    throw new Error(
      `Build-time probe failed hardened runtime signing: ${signInfo.errors.join("; ")}`,
    );
  }

  const hostArch = process.arch === "arm64" ? "arm64" : "x86_64";
  const canExecute =
    targetConfig.osxArch === hostArch ||
    (hostArch === "arm64" &&
      targetConfig.osxArch === "x86_64" &&
      fs.existsSync("/Library/Apple/usr/libexec/oah/libRosettaRuntime"));

  if (!canExecute) {
    return;
  }

  const executionMode =
    target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";
  process.stderr.write(
    `[duckdb-kit] Executing isolated sandboxed probe for ${targetConfig.osxArch}...\n`,
  );
  const { runResult } = await runSandboxedProbe({
    binaryPath: probeBinaryPath,
    executionMode,
    workDir: probeDir,
  });
  if (runResult.exitCode !== 0 || runResult.signal !== null) {
    throw new Error(
      `Sandboxed build-time probe failed (exit=${String(runResult.exitCode)}, signal=${String(runResult.signal)}): ${runResult.stderr.trim()}`,
    );
  }

  const payload = JSON.parse(runResult.stdout);
  if (payload.duckdbVersion !== `v${inputs.duckdbVersion}`) {
    throw new Error(
      `Build-time probe reported unexpected DuckDB version '${payload.duckdbVersion}'`,
    );
  }
  if (payload.xlsxDriverRegistered !== false) {
    throw new Error(
      "Build-time probe reported forbidden GDAL XLSX driver registered",
    );
  }
}

/**
 * Compiles all native dependencies and DuckDB static archives offline, stages
 * headers, PROJ data, and third-party license notices into `stagingDir`, and
 * runs the build-time hardened sandboxed probe.
 *
 * Called by `buildKit` on a cache miss and hashed by `getRecipeSha256` so any
 * change to component flags, patches, rewrites, or staging invalidates kits.
 */
export async function buildNativeKit(options) {
  const {
    target,
    targetConfig,
    toolchain,
    sources,
    extensionsCmakePath,
    workDir,
    stagingDir,
    inputs,
    buildOptions,
    duckdbCommit,
    spatialCommit,
  } = options;

  if (typeof duckdbCommit !== "string" || duckdbCommit.length === 0) {
    throw new Error("buildNativeKit requires a non-empty duckdbCommit");
  }
  if (typeof spatialCommit !== "string" || spatialCommit.length === 0) {
    throw new Error("buildNativeKit requires a non-empty spatialCommit");
  }

  const ninjaPath = execFileSync("which", ["ninja"], {
    encoding: "utf8",
  }).trim();
  const python3Path = execFileSync("which", ["python3"], {
    encoding: "utf8",
  }).trim();

  const jobs = Math.max(1, os.cpus().length);
  const srcRoot = path.join(workDir, "src");
  const buildRoot = path.join(workDir, "build");
  const depsPrefix = path.join(workDir, "deps-prefix");
  fs.mkdirSync(srcRoot, { recursive: true });
  fs.mkdirSync(buildRoot, { recursive: true });
  fs.mkdirSync(depsPrefix, { recursive: true });

  const env = makeBuildEnvFromHost(depsPrefix, toolchain.deploymentTarget);
  const prefixMapCmakePath = writePrefixMapCmakeFile(workDir);
  const commonCmakeArgs = makeCommonCmakeArgs({
    targetConfig,
    toolchain,
    depsPrefix,
    ninjaPath,
    buildOptions,
    workDir,
    prefixMapCmakePath,
  });

  // Extract all verified source archives offline.
  const extracted = {};
  await Object.values(sources).reduce(async (previous, source) => {
    await previous;
    extracted[source.name] = await _extractTarball(
      source.archivePath,
      path.join(srcRoot, source.name),
    );
  }, Promise.resolve());

  // Strip compiled-in host prefix macros before configuring PROJ and GDAL.
  neutralizeBuiltInPrefixPaths({
    proj: extracted.proj,
    gdal: extracted.gdal,
  });

  const spatialPortsDir = path.join(extracted["duckdb-spatial"], "vcpkg_ports");

  // 1. zlib
  await _cmakeConfigureBuildInstall({
    name: "zlib",
    sourceDir: extracted.zlib,
    buildDir: path.join(buildRoot, "zlib"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DZLIB_BUILD_EXAMPLES=OFF",
      "-DSKIP_INSTALL_FILES=ON",
    ],
    env,
    jobs,
  });
  _removeDylibsInDir(path.join(depsPrefix, "lib"));

  // 2. expat
  const expatCmakeDir = fs.existsSync(
    path.join(extracted.expat, "CMakeLists.txt"),
  )
    ? extracted.expat
    : path.join(extracted.expat, "expat");
  await _cmakeConfigureBuildInstall({
    name: "expat",
    sourceDir: expatCmakeDir,
    buildDir: path.join(buildRoot, "expat"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DEXPAT_BUILD_EXAMPLES=OFF",
      "-DEXPAT_BUILD_TESTS=OFF",
      "-DEXPAT_BUILD_TOOLS=OFF",
      "-DEXPAT_BUILD_DOCS=OFF",
      "-DEXPAT_SHARED_LIBS=OFF",
      "-DEXPAT_BUILD_PKGCONFIG=ON",
    ],
    env,
    jobs,
  });

  // 3. sqlite3 (using duckdb-spatial's port CMakeLists and URI/RTREE flags)
  const sqlitePortDir = path.join(spatialPortsDir, "sqlite3");
  await _applyPatchFile(
    extracted.sqlite3,
    path.join(sqlitePortDir, "add-config-include.patch"),
  );
  fs.copyFileSync(
    path.join(sqlitePortDir, "CMakeLists.txt"),
    path.join(extracted.sqlite3, "CMakeLists.txt"),
  );
  fs.copyFileSync(
    path.join(sqlitePortDir, "sqlite3.pc.in"),
    path.join(extracted.sqlite3, "sqlite3.pc.in"),
  );
  fs.writeFileSync(
    path.join(extracted.sqlite3, "sqlite3-vcpkg-config.h"),
    makeSqliteConfigHeader(),
    "utf8",
  );
  await _cmakeConfigureBuildInstall({
    name: "sqlite3",
    sourceDir: extracted.sqlite3,
    buildDir: path.join(buildRoot, "sqlite3"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DSQLITE3_SKIP_TOOLS=ON",
      `-DPKGCONFIG_VERSION=${sources.sqlite3.version}`,
    ],
    env,
    jobs,
  });
  fs.copyFileSync(
    path.join(sqlitePortDir, "sqlite3-config.in.cmake"),
    path.join(
      depsPrefix,
      "share",
      "unofficial-sqlite3",
      "unofficial-sqlite3-config.cmake",
    ),
  );

  // 4. geos (kept as separate libgeos.a and libgeos_c.a for LGPL relinking)
  const geosBuildDir = path.join(buildRoot, "geos");
  await _cmakeConfigureBuildInstall({
    name: "geos",
    sourceDir: extracted.geos,
    buildDir: geosBuildDir,
    configureArgs: makeGeosCmakeArgs({
      sourceDir: extracted.geos,
      buildDir: geosBuildDir,
      targetConfig,
      toolchain,
      installPrefix: depsPrefix,
      ninjaPath,
      buildOptions,
      workDir,
      prefixMapCmakePath,
    }),
    env,
    jobs,
  });

  // 5. proj (builds libproj.a and share/proj/proj.db offline)
  const projPortDir = path.join(spatialPortsDir, "proj");
  await PROJ_PATCHES.reduce(async (previous, patchName) => {
    await previous;
    await _applyPatchFile(extracted.proj, path.join(projPortDir, patchName));
  }, Promise.resolve());
  await _cmakeConfigureBuildInstall({
    name: "proj",
    sourceDir: extracted.proj,
    buildDir: path.join(buildRoot, "proj"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DNLOHMANN_JSON_ORIGIN=internal",
      "-DENABLE_CURL=OFF",
      "-DENABLE_TIFF=OFF",
      "-DBUILD_APPS=OFF",
      "-DBUILD_TESTING=OFF",
      "-DEXE_SQLITE3=/usr/bin/sqlite3",
    ],
    env,
    jobs,
  });

  // 6. gdal (static vector drivers, offline, with duckdb-spatial's patches)
  const gdalPortDir = path.join(spatialPortsDir, "gdal");
  await GDAL_PATCHES.reduce(async (previous, patchName) => {
    await previous;
    await _applyPatchFile(extracted.gdal, path.join(gdalPortDir, patchName));
  }, Promise.resolve());

  const flatbuffersBase = path.join(
    extracted.gdal,
    "ogr",
    "ogrsf_frmts",
    "flatgeobuf",
    "flatbuffers",
    "base.h",
  );
  if (fs.existsSync(flatbuffersBase)) {
    const original = fs.readFileSync(flatbuffersBase, "utf8");
    fs.writeFileSync(
      flatbuffersBase,
      original.replaceAll('__has_include("absl/strings/string_view.h")', "(0)"),
      "utf8",
    );
  }

  await _cmakeConfigureBuildInstall({
    name: "gdal",
    sourceDir: extracted.gdal,
    buildDir: path.join(buildRoot, "gdal"),
    cmakeArgs: makeGdalCmakeArgs({
      commonCmakeArgs,
      depsPrefix,
      buildOptions,
    }),
    env,
    jobs,
  });

  // 7. Patch duckdb-spatial with DuckDB's release patch and build DuckDB.
  const spatialReleasePatchDir = path.join(
    extracted.duckdb,
    ".github",
    "patches",
    "extensions",
    "spatial",
  );
  if (fs.existsSync(spatialReleasePatchDir)) {
    const patchFiles = fs
      .readdirSync(spatialReleasePatchDir)
      .filter((name) => name.endsWith(".patch"))
      .sort();
    await patchFiles.reduce(async (previous, patchName) => {
      await previous;
      await _applyPatchFile(
        extracted["duckdb-spatial"],
        path.join(spatialReleasePatchDir, patchName),
      );
    }, Promise.resolve());
  }

  const networkFlag = buildOptions.spatialUseNetwork ? "ON" : "OFF";
  const geosFlag = buildOptions.spatialUseGeos ? "ON" : "OFF";
  const duckdbBuildDir = path.join(buildRoot, "duckdb");
  const duckdbCommitShort = duckdbCommit.slice(0, 10);
  await _cmakeConfigureBuildInstall({
    name: `duckdb (${target})`,
    sourceDir: extracted.duckdb,
    buildDir: duckdbBuildDir,
    cmakeArgs: [
      ...commonCmakeArgs,
      `-DPython3_EXECUTABLE=${python3Path}`,
      `-DOVERRIDE_GIT_DESCRIBE=v${inputs.duckdbVersion}-0-g${duckdbCommitShort}`,
      `-DDUCKDB_EXPLICIT_PLATFORM=${targetConfig.duckdbPlatform}`,
      `-DDUCKDB_EXTENSION_CONFIGS=${extensionsCmakePath}`,
      `-DDUCKDB_SPATIAL_SOURCE_DIR=${extracted["duckdb-spatial"]}`,
      `-DDUCKDB_SPATIAL_EXTENSION_VERSION=${spatialCommit}`,
      "-DBUILD_MAIN_DUCKDB_LIBRARY=ON",
      `-DEXTENSION_STATIC_BUILD=${buildOptions.extensionStaticBuild ? "ON" : "OFF"}`,
      `-DDISABLE_EXTENSION_LOAD=${buildOptions.disableExtensionLoad ? "ON" : "OFF"}`,
      "-DBUILD_SHELL=OFF",
      "-DBUILD_UNITTESTS=OFF",
      `-DSPATIAL_USE_GEOS=${geosFlag}`,
      `-DSPATIAL_USE_NETWORK=${networkFlag}`,
      `-DZLIB_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DZLIB_LIBRARY=${path.join(depsPrefix, "lib", "libz.a")}`,
      `-DEXPAT_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DEXPAT_LIBRARY=${path.join(depsPrefix, "lib", "libexpat.a")}`,
    ],
    env,
    jobs,
    targets: [
      "duckdb_static",
      "duckdb_generated_extension_loader",
      "core_functions_extension",
      "parquet_extension",
      "json_extension",
      "icu_extension",
      "spatial_extension",
    ],
  });

  // Collect kit outputs into stagingDir.
  const includeDir = path.join(stagingDir, "include");
  const libDir = path.join(stagingDir, "lib");
  const projDataDir = path.join(stagingDir, "share", "proj");
  const licensesDir = path.join(stagingDir, "licenses");
  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projDataDir, { recursive: true });
  fs.mkdirSync(licensesDir, { recursive: true });

  const duckdbIncludeSrc = path.join(extracted.duckdb, "src", "include");
  fs.cpSync(
    path.join(duckdbIncludeSrc, "duckdb"),
    path.join(includeDir, "duckdb"),
    { recursive: true },
  );
  ["duckdb.h", "duckdb.hpp", "duckdb_extension.h"].forEach((header) => {
    fs.copyFileSync(
      path.join(duckdbIncludeSrc, header),
      path.join(includeDir, header),
    );
  });

  const archiveSources = {
    "libduckdb_static.a": path.join(
      duckdbBuildDir,
      "src",
      "libduckdb_static.a",
    ),
    "libduckdb_generated_extension_loader.a": path.join(
      duckdbBuildDir,
      "extension",
      "libduckdb_generated_extension_loader.a",
    ),
    "libcore_functions_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "core_functions",
      "libcore_functions_extension.a",
    ),
    "libparquet_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "parquet",
      "libparquet_extension.a",
    ),
    "libjson_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "json",
      "libjson_extension.a",
    ),
    "libicu_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "icu",
      "libicu_extension.a",
    ),
    "libspatial_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "spatial",
      "libspatial_extension.a",
    ),
    "libgdal.a": path.join(depsPrefix, "lib", "libgdal.a"),
    "libproj.a": path.join(depsPrefix, "lib", "libproj.a"),
    "libgeos_c.a": path.join(depsPrefix, "lib", "libgeos_c.a"),
    "libgeos.a": path.join(depsPrefix, "lib", "libgeos.a"),
    "libexpat.a": path.join(depsPrefix, "lib", "libexpat.a"),
    "libsqlite3.a": path.join(depsPrefix, "lib", "libsqlite3.a"),
    "libz.a": path.join(depsPrefix, "lib", "libz.a"),
  };

  Object.entries(archiveSources).forEach(([archiveName, srcPath]) => {
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Expected built static archive not found: ${srcPath}`);
    }
    fs.copyFileSync(srcPath, path.join(libDir, archiveName));
  });

  fs.cpSync(path.join(depsPrefix, "share", "proj"), projDataDir, {
    recursive: true,
  });

  const licenses = _stageKitLicenses(inputs, extracted, stagingDir);

  await _runBuildTimeSandboxedProbe({
    target,
    targetConfig,
    toolchain,
    stagingDir,
    workDir,
    inputs,
  });

  return {
    extensions: [...inputs.extensions].sort(),
    licenses,
  };
}

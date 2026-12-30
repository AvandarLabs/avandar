/**
 * Per-dependency offline CMake build functions for zlib, expat, sqlite3, GEOS,
 * PROJ, GDAL, and DuckDB static archives.
 */
import fs from "node:fs";
import path from "node:path";
import {
  GDAL_PATCHES,
  makeGdalCmakeArgs,
  makeGeosCmakeArgs,
  makeSqliteConfigHeader,
  PROJ_PATCHES,
} from "../recipeHelpers.mjs";
import {
  applyPatchFile,
  cmakeConfigureBuildInstall,
  extractTarball,
  removeDylibsInDir,
} from "./archiveAndCmake.mjs";

const DUCKDB_BUILD_TARGETS = [
  "duckdb_static",
  "duckdb_generated_extension_loader",
  "core_functions_extension",
  "parquet_extension",
  "json_extension",
  "icu_extension",
  "spatial_extension",
];

/**
 * Extracts every verified source tarball sequentially into `srcRoot` and
 * returns a map from source name to extracted directory path.
 *
 * Called by `buildNativeKit` before neutralizing prefixes and building deps.
 */
export async function extractAllSources(sources, srcRoot) {
  const extracted = {};
  for (const source of Object.values(sources)) {
    extracted[source.name] = await extractTarball(
      source.archivePath,
      path.join(srcRoot, source.name),
    );
  }
  return extracted;
}

/**
 * Builds and installs static `libz.a`, removing any `.dylib` outputs from
 * `depsPrefix/lib`. Called by `buildNativeKit`.
 */
export async function buildZlib(context) {
  const { extracted, buildRoot, depsPrefix, commonCmakeArgs, env, jobs } =
    context;
  await cmakeConfigureBuildInstall({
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
  removeDylibsInDir(path.join(depsPrefix, "lib"));
}

/**
 * Builds and installs static `libexpat.a` with pkg-config metadata. Called by
 * `buildNativeKit`.
 */
export async function buildExpat(context) {
  const { extracted, buildRoot, commonCmakeArgs, env, jobs } = context;
  const expatCmakeDir = fs.existsSync(
    path.join(extracted.expat, "CMakeLists.txt"),
  )
    ? extracted.expat
    : path.join(extracted.expat, "expat");
  await cmakeConfigureBuildInstall({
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
}

/**
 * Applies the spatial SQLite port files, builds static `libsqlite3.a`, and
 * installs its CMake config file. Called by `buildNativeKit`.
 */
export async function buildSqlite3(context) {
  const {
    extracted,
    spatialPortsDir,
    buildRoot,
    depsPrefix,
    commonCmakeArgs,
    sources,
    env,
    jobs,
  } = context;
  const sqlitePortDir = path.join(spatialPortsDir, "sqlite3");
  await applyPatchFile(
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
  await cmakeConfigureBuildInstall({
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
}

/**
 * Builds and installs standalone `libgeos.a` and `libgeos_c.a` using the
 * canonical GEOS CMake recipe flags. Called by `buildNativeKit`.
 */
export async function buildGeos(context) {
  const {
    extracted,
    buildRoot,
    depsPrefix,
    targetConfig,
    toolchain,
    ninjaPath,
    buildOptions,
    workDir,
    prefixMapCmakePath,
    env,
    jobs,
  } = context;
  const geosBuildDir = path.join(buildRoot, "geos");
  await cmakeConfigureBuildInstall({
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
}

/**
 * Applies PROJ port patches and builds static `libproj.a` along with offline
 * `share/proj/proj.db`. Called by `buildNativeKit`.
 */
export async function buildProj(context) {
  const { extracted, spatialPortsDir, buildRoot, commonCmakeArgs, env, jobs } =
    context;
  const projPortDir = path.join(spatialPortsDir, "proj");
  for (const patchName of PROJ_PATCHES) {
    await applyPatchFile(extracted.proj, path.join(projPortDir, patchName));
  }
  await cmakeConfigureBuildInstall({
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
}

/**
 * Applies GDAL port patches, neutralizes abseil string_view probing, and
 * builds offline static `libgdal.a`. Called by `buildNativeKit`.
 */
export async function buildGdal(context) {
  const {
    extracted,
    spatialPortsDir,
    buildRoot,
    depsPrefix,
    commonCmakeArgs,
    buildOptions,
    env,
    jobs,
  } = context;
  const gdalPortDir = path.join(spatialPortsDir, "gdal");
  for (const patchName of GDAL_PATCHES) {
    await applyPatchFile(extracted.gdal, path.join(gdalPortDir, patchName));
  }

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

  await cmakeConfigureBuildInstall({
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
}

/**
 * Applies DuckDB's release spatial patches and builds the DuckDB static core
 * and extension archives, returning the DuckDB build directory path.
 *
 * Called by `buildNativeKit` after all native dependencies are installed.
 */
export async function buildDuckdb(context) {
  const {
    target,
    targetConfig,
    extracted,
    buildRoot,
    depsPrefix,
    commonCmakeArgs,
    extensionsCmakePath,
    python3Path,
    inputs,
    buildOptions,
    duckdbCommit,
    spatialCommit,
    env,
    jobs,
  } = context;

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
    for (const patchName of patchFiles) {
      await applyPatchFile(
        extracted["duckdb-spatial"],
        path.join(spatialReleasePatchDir, patchName),
      );
    }
  }

  const networkFlag = buildOptions.spatialUseNetwork ? "ON" : "OFF";
  const geosFlag = buildOptions.spatialUseGeos ? "ON" : "OFF";
  const duckdbBuildDir = path.join(buildRoot, "duckdb");
  const duckdbCommitShort = duckdbCommit.slice(0, 10);
  await cmakeConfigureBuildInstall({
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
    targets: DUCKDB_BUILD_TARGETS,
  });

  return duckdbBuildDir;
}

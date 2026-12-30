/**
 * CMake argument, build environment, prefix-map, SQLite config header, and
 * link-flag builders shared by native kit builds and GEOS relinking.
 */
import fs from "node:fs";
import path from "node:path";
import {
  KIT_STATIC_ARCHIVES,
  OGR_DISABLED_DRIVERS,
  OGR_ENABLED_DRIVERS,
  OGR_NETWORK_DRIVERS,
  REQUIRED_SYSTEM_LIBS,
} from "./constants.mjs";

function _makeCmakeBracketString(value, eqCount = 2) {
  const equals = "=".repeat(eqCount);
  if (value.includes(`]${equals}]`) || value.endsWith(`]${equals}`)) {
    return _makeCmakeBracketString(value, eqCount + 1);
  }
  return `[${equals}[${value}]${equals}]`;
}

/**
 * Writes a CMake `CMAKE_PROJECT_INCLUDE` script inside `workDir` that adds
 * `-ffile-prefix-map=<workDir>=/duckdb-kit` via `add_compile_options`.
 *
 * Call before configuring CMake targets so work directories containing spaces
 * remain a single quoted compiler argument under Ninja.
 */
export function writePrefixMapCmakeFile(workDir) {
  if (typeof workDir !== "string" || workDir.length === 0) {
    throw new Error("writePrefixMapCmakeFile requires a non-empty workDir");
  }
  fs.mkdirSync(workDir, { recursive: true });
  const filePath = path.join(workDir, "prefix-map.cmake");
  const flag = _makeCmakeBracketString(
    `-ffile-prefix-map=${workDir}=/duckdb-kit`,
  );
  fs.writeFileSync(filePath, `add_compile_options(${flag})\n`, "utf8");
  return filePath;
}

/**
 * Constructs an allowlisted build environment for CMake and Ninja subprocesses,
 * stripping ambient compiler, linker, and search-path variables so host shell
 * state cannot leak into compiled archives.
 */
export function makeBuildEnvFromHost(
  depsPrefix,
  deploymentTarget,
  hostEnv = process.env,
) {
  const pkgConfigDir = path.join(depsPrefix, "lib", "pkgconfig");
  const allowed = ["PATH", "HOME", "TMPDIR", "LANG", "DEVELOPER_DIR"].reduce(
    (acc, key) => {
      if (typeof hostEnv[key] === "string") {
        acc[key] = hostEnv[key];
      }
      return acc;
    },
    {},
  );

  return {
    ...allowed,
    MACOSX_DEPLOYMENT_TARGET: deploymentTarget,
    PKG_CONFIG_PATH: pkgConfigDir,
    PKG_CONFIG_LIBDIR: pkgConfigDir,
  };
}

/**
 * Builds the shared CMake argument list applied to every native dependency and
 * DuckDB itself, including target arch, SDK sysroot, prefix isolation, and a
 * `CMAKE_PROJECT_INCLUDE` prefix-map file that handles spaced paths cleanly.
 */
export function makeCommonCmakeArgs(options) {
  const {
    targetConfig,
    toolchain,
    depsPrefix,
    ninjaPath,
    buildOptions = {},
    workDir,
    prefixMapCmakePath,
  } = options;
  if (typeof workDir !== "string" || workDir.length === 0) {
    throw new Error("makeCommonCmakeArgs requires a non-empty workDir");
  }
  const cmakeBuildType = buildOptions.cmakeBuildType ?? "Release";
  const resolvedPrefixMapCmakePath =
    prefixMapCmakePath ?? path.join(workDir, "prefix-map.cmake");

  return [
    "-G",
    "Ninja",
    `-DCMAKE_MAKE_PROGRAM=${ninjaPath}`,
    `-DCMAKE_C_COMPILER=${toolchain.ccPath}`,
    `-DCMAKE_CXX_COMPILER=${toolchain.cxxPath}`,
    `-DCMAKE_BUILD_TYPE=${cmakeBuildType}`,
    "-DCMAKE_POLICY_VERSION_MINIMUM=3.5",
    `-DCMAKE_OSX_ARCHITECTURES=${targetConfig.osxArch}`,
    `-DCMAKE_OSX_DEPLOYMENT_TARGET=${toolchain.deploymentTarget}`,
    `-DCMAKE_OSX_SYSROOT=${toolchain.macosSdkPath}`,
    `-DCMAKE_INSTALL_PREFIX=${depsPrefix}`,
    `-DCMAKE_PREFIX_PATH=${depsPrefix}`,
    "-DCMAKE_IGNORE_PREFIX_PATH=/opt/homebrew;/usr/local",
    "-DCMAKE_FIND_USE_SYSTEM_ENVIRONMENT_PATH=OFF",
    "-DCMAKE_FIND_FRAMEWORK=LAST",
    "-DCMAKE_POSITION_INDEPENDENT_CODE=ON",
    "-DBUILD_SHARED_LIBS=OFF",
    `-DCMAKE_PROJECT_INCLUDE=${resolvedPrefixMapCmakePath}`,
  ];
}

/**
 * Builds the canonical CMake configure arguments for GEOS so both full kit
 * builds and standalone LGPL GEOS rebuilds share identical compiler, target,
 * and prefix-map flags.
 */
export function makeGeosCmakeArgs(options) {
  const {
    sourceDir,
    buildDir,
    targetConfig,
    toolchain,
    installPrefix,
    ninjaPath,
    buildOptions = { cmakeBuildType: "Release" },
    workDir,
    prefixMapCmakePath,
  } = options;

  const commonCmakeArgs = makeCommonCmakeArgs({
    targetConfig,
    toolchain,
    depsPrefix: installPrefix,
    ninjaPath,
    buildOptions,
    workDir,
    prefixMapCmakePath,
  });

  return [
    "-S",
    sourceDir,
    "-B",
    buildDir,
    ...commonCmakeArgs,
    "-DBUILD_ASTYLE=OFF",
    "-DBUILD_DOCUMENTATION=OFF",
    "-DBUILD_GEOSOP=OFF",
    "-DBUILD_TESTING=OFF",
    "-DBUILD_BENCHMARKS=OFF",
  ];
}

/**
 * Builds the canonical CMake arguments for static offline GDAL 3.8.5 with
 * plugin autoload disabled, XLSX explicitly turned off, and only the pinned
 * offline OGR vector drivers enabled.
 */
export function makeGdalCmakeArgs(options) {
  const { commonCmakeArgs, depsPrefix, buildOptions = {} } = options;
  const networkFlag = buildOptions.spatialUseNetwork ? "ON" : "OFF";
  const geosFlag = buildOptions.spatialUseGeos === false ? "OFF" : "ON";

  const gdalDriverArgs = [
    ...OGR_ENABLED_DRIVERS.map((driver) => `-DOGR_ENABLE_DRIVER_${driver}=ON`),
    ...OGR_DISABLED_DRIVERS.map(
      (driver) => `-DOGR_ENABLE_DRIVER_${driver}=OFF`,
    ),
    ...OGR_NETWORK_DRIVERS.map(
      (driver) => `-DOGR_ENABLE_DRIVER_${driver}=${networkFlag}`,
    ),
  ];

  return [
    ...commonCmakeArgs,
    "-DBUILD_DOCS=OFF",
    "-DBUILD_TESTING=OFF",
    "-DBUILD_APPS=OFF",
    "-DBUILD_PYTHON_BINDINGS=OFF",
    "-DGDAL_AUTOLOAD_PLUGINS=OFF",
    "-DGDAL_OBJECT_LIBRARIES_POSITION_INDEPENDENT_CODE=ON",
    "-DGDAL_USE_EXTERNAL_LIBS=OFF",
    "-DGDAL_USE_INTERNAL_LIBS=ON",
    "-DGDAL_USE_ZLIB=ON",
    "-DGDAL_USE_ZLIB_INTERNAL=OFF",
    "-DGDAL_USE_PNG=OFF",
    "-DGDAL_USE_PNG_INTERNAL=OFF",
    "-DGDAL_USE_JPEG=OFF",
    "-DGDAL_USE_JPEG_INTERNAL=OFF",
    "-DGDAL_USE_GIF=OFF",
    "-DGDAL_USE_GIF_INTERNAL=OFF",
    "-DGDAL_USE_QHULL=OFF",
    "-DGDAL_USE_QHULL_INTERNAL=OFF",
    "-DGDAL_USE_LERC=OFF",
    "-DGDAL_USE_LERC_INTERNAL=OFF",
    `-DGDAL_USE_GEOS=${geosFlag}`,
    "-DGDAL_USE_SQLITE3=ON",
    "-DGDAL_USE_EXPAT=ON",
    "-DGDAL_USE_ICONV=ON",
    `-DGDAL_USE_CURL=${networkFlag}`,
    `-DGDAL_USE_OPENSSL=${networkFlag}`,
    "-DGDAL_USE_ARROW=OFF",
    "-DGDAL_USE_HDF5=OFF",
    "-DGDAL_USE_LIBKML=OFF",
    "-DCMAKE_DISABLE_FIND_PACKAGE_Arrow=ON",
    "-DCMAKE_DISABLE_FIND_PACKAGE_HDF5=ON",
    "-DACCEPT_MISSING_SQLITE3_RTREE=ON",
    "-DACCEPT_MISSING_SQLITE3_MUTEX_ALLOC=ON",
    `-DZLIB_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
    `-DZLIB_LIBRARY=${path.join(depsPrefix, "lib", "libz.a")}`,
    `-DEXPAT_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
    `-DEXPAT_LIBRARY=${path.join(depsPrefix, "lib", "libexpat.a")}`,
    `-DSQLite3_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
    `-DSQLite3_LIBRARY=${path.join(depsPrefix, "lib", "libsqlite3.a")}`,
    "-DGDAL_BUILD_OPTIONAL_DRIVERS=OFF",
    "-DOGR_BUILD_OPTIONAL_DRIVERS=OFF",
    ...gdalDriverArgs,
  ];
}

/**
 * Generates the compile-time `sqlite3-vcpkg-config.h` header required by the
 * spatial SQLite port for RTREE, unlock notify, and column metadata support.
 */
export function makeSqliteConfigHeader() {
  return [
    "#ifndef SQLITE_API",
    "#define SQLITE_API",
    "#endif",
    "#define SQLITE_ENABLE_UNLOCK_NOTIFY 1",
    "#define SQLITE_ENABLE_RTREE 1",
    "#define SQLITE_ENABLE_COLUMN_METADATA 1",
    "#define SQLITE_OS_UNIX 1",
    "",
  ].join("\n");
}

/**
 * Computes the exact ordered `linkFlags` array expected for a kit rooted at
 * `kitRoot`, containing all transitive static archives after the core archive
 * followed by required Apple system libraries.
 */
export function makeExpectedLinkFlagsFromKitRoot(kitRoot) {
  const libDir = path.join(kitRoot, "lib");
  return [
    ...KIT_STATIC_ARCHIVES.slice(1).map((archiveName) =>
      path.join(libDir, archiveName),
    ),
    ...REQUIRED_SYSTEM_LIBS,
  ];
}

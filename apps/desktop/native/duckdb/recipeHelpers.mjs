/**
 * Canonical build recipe constants and CMake argument builders for the native
 * DuckDB and spatial static kit. Hashing this module with `buildNativeKit.mjs`
 * and committed notice files invalidates the cache on any build input change.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sha256Buffer, sha256File } from "./toolchainHelpers.mjs";

/**
 * Absolute path to this recipe module, located beside `buildNativeKit.mjs` and
 * `inputs.json` for computing kit cache digests.
 */
export const DEFAULT_RECIPE_PATH = fileURLToPath(import.meta.url);

const MODULE_DIR = path.dirname(DEFAULT_RECIPE_PATH);

/**
 * Ordered static archive inventory produced for every macOS kit, with the core
 * archive first (`libduckdb_static.a`) followed by transitive archives in link
 * order. Used by staging, manifest generation, validation, and relinking.
 */
export const KIT_STATIC_ARCHIVES = [
  "libduckdb_static.a",
  "libduckdb_generated_extension_loader.a",
  "libcore_functions_extension.a",
  "libparquet_extension.a",
  "libjson_extension.a",
  "libicu_extension.a",
  "libspatial_extension.a",
  "libgdal.a",
  "libproj.a",
  "libgeos_c.a",
  "libgeos.a",
  "libexpat.a",
  "libsqlite3.a",
  "libz.a",
];

/**
 * Static archives that must never define GEOS symbols, preserving clean LGPL
 * relink separation in `libgeos_c.a` and `libgeos.a`. Checked during kit
 * validation.
 */
export const FORBIDDEN_GEOS_HOST_ARCHIVES = [
  "libduckdb_static.a",
  "libspatial_extension.a",
  "libgdal.a",
];

/**
 * Exact sorted set of DuckDB extensions statically compiled into every kit.
 * Used for manifest validation and probe loaded-extension checks.
 */
export const REQUIRED_EXTENSIONS = [
  "core_functions",
  "icu",
  "json",
  "parquet",
  "spatial",
];

/**
 * Mapping from required DuckDB extension names to their C++ loader class names
 * in `libduckdb_generated_extension_loader.a`, used for static symbol checks.
 */
export const REQUIRED_EXTENSION_CLASSES = {
  core_functions: "CoreFunctionsExtension",
  icu: "IcuExtension",
  json: "JsonExtension",
  parquet: "ParquetExtension",
  spatial: "SpatialExtension",
};

/**
 * Apple system libraries required after the static archives when linking a
 * consumer or probe binary against a macOS kit.
 */
export const REQUIRED_SYSTEM_LIBS = ["-liconv", "-lc++"];

/**
 * Exact offline GDAL/OGR vector drivers enabled in `libgdal.a` (41 drivers,
 * excluding Excel/XLSX and network drivers, with `ODS` still enabled).
 * Consumed by `makeGdalCmakeArgs`.
 */
export const OGR_ENABLED_DRIVERS = [
  "MEM",
  "GEOJSON",
  "GML",
  "TAB",
  "SHAPE",
  "KML",
  "VRT",
  "AVC",
  "NTF",
  "LVBAG",
  "S57",
  "CSV",
  "DGN",
  "GMT",
  "TIGER",
  "GEOCONCEPT",
  "GEORSS",
  "DXF",
  "PGDUMP",
  "GPSBABEL",
  "EDIGEO",
  "SXF",
  "OPENFILEGDB",
  "WASP",
  "SELAFIN",
  "JML",
  "VDV",
  "FLATGEOBUF",
  "MAPML",
  "GPX",
  "SVG",
  "SQLITE",
  "GPKG",
  "OSM",
  "CAD",
  "ODS",
  "VFK",
  "MVT",
  "PMTILES",
  "JSONFG",
  "GTFS",
];

/**
 * GDAL/OGR drivers explicitly forced off in `makeGdalCmakeArgs` so Excel/XLSX
 * parsing never enters the spatial binary (the `ODS` driver stays enabled).
 */
export const OGR_DISABLED_DRIVERS = ["XLSX"];

/**
 * Network-capable GDAL/OGR drivers toggled by `buildOptions.spatialUseNetwork`
 * (always OFF for offline desktop kits).
 */
export const OGR_NETWORK_DRIVERS = [
  "AMIGOCLOUD",
  "CARTO",
  "WFS",
  "NGW",
  "ELASTIC",
  "CSW",
  "PLSCENES",
];

/**
 * Ordered `duckdb-spatial` port patches applied to extracted GDAL 3.8.5 sources
 * prior to CMake configuration.
 */
export const GDAL_PATCHES = [
  "find-link-libraries.patch",
  "fix-gdal-target-interfaces.patch",
  "target-is-valid.patch",
  "duckdb_gdal_json.patch",
  "duckdb_gdal_remove_filehandler.patch",
];

/**
 * Ordered `duckdb-spatial` port patches applied to extracted PROJ 9.1.1 sources
 * prior to CMake configuration.
 */
export const PROJ_PATCHES = [
  "fix-proj4-targets-cmake.patch",
  "remove-doc.patch",
];

/**
 * Public-domain notice written to `<kit>/licenses/sqlite3.txt` because the
 * upstream SQLite amalgamation tarball ships no standalone license file.
 */
export const SQLITE_PUBLIC_DOMAIN_NOTICE = [
  "SQLite is in the Public Domain.",
  "https://www.sqlite.org/copyright.html",
  "",
].join("\n");

function _replaceRequiredPatternsInFile(filePath, replacements) {
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Expected source file not found for prefix rewrite: ${filePath}`,
    );
  }
  const original = fs.readFileSync(filePath, "utf8");
  const updated = replacements.reduce((content, rule) => {
    if (!rule.pattern.test(content)) {
      throw new Error(
        `Expected pattern for ${rule.label} not found in ${filePath}`,
      );
    }
    return content.replace(rule.pattern, rule.replacement);
  }, original);
  fs.writeFileSync(filePath, updated, "utf8");
}

function _makeCmakeBracketString(value, eqCount = 2) {
  const equals = "=".repeat(eqCount);
  if (value.includes(`]${equals}]`) || value.endsWith(`]${equals}`)) {
    return _makeCmakeBracketString(value, eqCount + 1);
  }
  return `[${equals}[${value}]${equals}]`;
}

/**
 * Computes a combined SHA-256 digest over `recipeHelpers.mjs`,
 * `buildNativeKit.mjs`, and every committed `repoLicenseFile` listed in
 * `inputs`. Include this value in kit cache keys so edits to build flags,
 * patches, or local notice files trigger a clean rebuild.
 */
export function getRecipeSha256(inputs, moduleDir = MODULE_DIR) {
  const resolvedInputs =
    inputs ??
    JSON.parse(fs.readFileSync(path.join(moduleDir, "inputs.json"), "utf8"));
  if (!resolvedInputs || !Array.isArray(resolvedInputs.sources)) {
    throw new Error("inputs.sources must be an array");
  }

  const repoLicenseFiles = resolvedInputs.sources.flatMap((source) =>
    (source.vendoredNotices ?? [])
      .map((notice) => notice.repoLicenseFile)
      .filter((relPath) => typeof relPath === "string" && relPath.length > 0),
  );
  const trackedPaths = [
    ...new Set([
      "recipeHelpers.mjs",
      "buildNativeKit.mjs",
      ...repoLicenseFiles,
    ]),
  ].sort();

  const lines = trackedPaths.map((relPath) => {
    const absPath = path.resolve(moduleDir, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Required build recipe input not found: ${absPath}`);
    }
    return `${relPath}\0${sha256File(absPath)}\n`;
  });

  return sha256Buffer(Buffer.from(lines.join(""), "utf8"));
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

/**
 * Rewrites compiled-in PROJ and GDAL fallback prefix macros to static
 * `/duckdb-kit/...` placeholders without altering `CMAKE_INSTALL_PREFIX` or
 * generated pkg-config files, preventing host worktree paths from entering
 * static archives. Throws if an expected pattern is absent.
 */
export function neutralizeBuiltInPrefixPaths(extracted) {
  _replaceRequiredPatternsInFile(
    path.join(extracted.proj, "src", "lib_proj.cmake"),
    [
      {
        label: "PROJ_DATA",
        pattern: /-DPROJ_DATA="\$\{PROJ_DATA_PATH\}"/,
        replacement: '-DPROJ_DATA="/duckdb-kit/share/proj"',
      },
    ],
  );

  _replaceRequiredPatternsInFile(
    path.join(extracted.gdal, "cmake", "template", "cpl_config.h.in"),
    [
      {
        label: "GDAL_PREFIX",
        pattern: /^#cmakedefine GDAL_PREFIX "@GDAL_PREFIX@"$/m,
        replacement: '#define GDAL_PREFIX "/duckdb-kit"',
      },
    ],
  );

  _replaceRequiredPatternsInFile(
    path.join(extracted.gdal, "gcore", "CMakeLists.txt"),
    [
      {
        label: "INST_DATA",
        pattern: /INST_DATA="\$\{INST_DATA_PATH\}"/,
        replacement: 'INST_DATA="/duckdb-kit/share/gdal"',
      },
      {
        label: "INSTALL_PLUGIN_FULL_DIR",
        pattern: /INSTALL_PLUGIN_FULL_DIR="\$\{INSTALL_PLUGIN_FULL_DIR\}"/,
        replacement: 'INSTALL_PLUGIN_FULL_DIR="/duckdb-kit/lib/gdalplugins"',
      },
    ],
  );

  _replaceRequiredPatternsInFile(
    path.join(extracted.gdal, "port", "CMakeLists.txt"),
    [
      {
        label: "cpl INST_DATA",
        pattern: /INST_DATA="\$\{INST_DATA_PATH\}"/,
        replacement: 'INST_DATA="/duckdb-kit/share/gdal"',
      },
      {
        label: "cpl SYSCONFDIR",
        pattern: /SYSCONFDIR="\$\{CMAKE_INSTALL_FULL_SYSCONFDIR\}"/,
        replacement: 'SYSCONFDIR="/duckdb-kit/etc"',
      },
    ],
  );
}

/**
 * Expands `inputs.json` into the complete, deterministically sorted inventory
 * of top-level and vendored third-party license notices expected inside a kit's
 * `licenses/` directory.
 */
export function getExpectedLicenseEntriesFromInputs(inputs) {
  if (!inputs || !Array.isArray(inputs.sources)) {
    throw new Error("inputs.sources must be an array");
  }

  return inputs.sources
    .flatMap((source) => {
      const topLevel = {
        name: source.name,
        version: source.version,
        license: source.license,
        relativePath: `licenses/${source.name}.txt`,
        sourceName: source.name,
        ...(source.licenseFile
          ? { sourceRelativePath: source.licenseFile }
          : {}),
      };

      const vendored = (source.vendoredNotices ?? []).map((notice) => {
        if (typeof notice.id !== "string" || notice.id.length === 0) {
          throw new Error(
            `Vendored notice entry under '${source.name}' must define a non-empty id`,
          );
        }
        if (
          typeof notice.version !== "string" ||
          notice.version.trim().length === 0
        ) {
          throw new Error(
            `Vendored notice '${source.name}/${notice.id}' must define an explicit non-empty version`,
          );
        }
        if (notice.version === source.version) {
          throw new Error(
            `Vendored notice '${source.name}/${notice.id}' must not reuse parent version '${source.version}'`,
          );
        }
        if (!notice.sourceRelativePath && !notice.repoLicenseFile) {
          throw new Error(
            `Vendored notice '${source.name}/${notice.id}' must define sourceRelativePath or repoLicenseFile`,
          );
        }
        return {
          name: `${source.name}/${notice.id}`,
          version: notice.version,
          license: notice.license,
          relativePath: `licenses/vendored/${source.name}/${notice.id}.txt`,
          sourceName: source.name,
          ...(notice.sourceRelativePath
            ? { sourceRelativePath: notice.sourceRelativePath }
            : {}),
          ...(notice.repoLicenseFile
            ? { repoLicenseFile: notice.repoLicenseFile }
            : {}),
        };
      });

      return [topLevel, ...vendored];
    })
    .sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}

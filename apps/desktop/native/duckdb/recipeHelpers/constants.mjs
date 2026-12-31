/**
 * Static archive, extension, GDAL driver, patch, and notice constants for the
 * native DuckDB and spatial kit recipe.
 */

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

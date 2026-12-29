# Offline static extension configuration for DuckDB 1.5.5 desktop native kits.
# All extensions are linked statically and external extension loading is disabled.

if(NOT DEFINED DUCKDB_SPATIAL_SOURCE_DIR
   OR NOT EXISTS "${DUCKDB_SPATIAL_SOURCE_DIR}/CMakeLists.txt")
  message(
    FATAL_ERROR
      "DUCKDB_SPATIAL_SOURCE_DIR must point to the verified local duckdb-spatial source tree"
  )
endif()

if(NOT DEFINED DUCKDB_SPATIAL_EXTENSION_VERSION
   OR "${DUCKDB_SPATIAL_EXTENSION_VERSION}" STREQUAL "")
  set(DUCKDB_SPATIAL_EXTENSION_VERSION
      "eb1e57c9d92c0f3f76eb03eaa52c315090f328cc")
endif()

# Indispensable built-in internal extension required by DuckDB core.
duckdb_extension_load(core_functions)

# Required statically linked extensions for local desktop queries and spatial CRS.
duckdb_extension_load(parquet)
duckdb_extension_load(json)
duckdb_extension_load(icu)
duckdb_extension_load(spatial
  SOURCE_DIR "${DUCKDB_SPATIAL_SOURCE_DIR}"
  INCLUDE_DIR "${DUCKDB_SPATIAL_SOURCE_DIR}/src/spatial"
  EXTENSION_VERSION "${DUCKDB_SPATIAL_EXTENSION_VERSION}"
)

# Disallow all optional extensions outside the pinned desktop extension set.
set(SKIP_EXTENSIONS
    autocomplete
    avro
    aws
    azure
    delta
    demo_capi
    ducklake
    encodings
    excel
    fts
    httpfs
    iceberg
    inet
    jemalloc
    mysql_scanner
    odbc_scanner
    postgres_scanner
    quack
    sqlite_scanner
    sqlsmith
    tpcds
    tpch
    vss
    CACHE STRING "Optional extensions disallowed from the pinned desktop kit"
          FORCE)

# Desktop Native DuckDB and Spatial Build Architecture

Avandar Desktop runs local analytics and geospatial queries inside a dedicated
query helper binary linked statically against DuckDB `1.5.5` and a pinned set
of five extensions (`core_functions`, `icu`, `json`, `parquet`, and `spatial`).
This document describes the static kit architecture, build and verification
commands, Rust linkage contract, LGPL-2.1-only GEOS relinking workflow,
clean-build comparison model, Windows x64 MSVC build recipe, and measured size
and performance tradeoffs.

## Architecture and Static Linking Outcome

The native kit pipeline under `apps/desktop/native/duckdb/` builds DuckDB and
every transitive geospatial dependency (`duckdb-spatial`, GEOS, GDAL, PROJ,
SQLite, Expat, and zlib) from pinned, SHA-256 and SHA-512 verified source
archives into single-architecture static archives. External extension loading
is disabled at compile time (`EXTENSION_STATIC_BUILD=ON`,
`DISABLE_EXTENSION_LOAD=ON`), network-backed spatial drivers are compiled out
(`SPATIAL_USE_NETWORK=OFF`), the GDAL Excel driver is disabled
(`-DOGR_ENABLE_DRIVER_XLSX=OFF`), GDAL dynamic plugin autoloading is compiled
out (`-DGDAL_AUTOLOAD_PLUGINS=OFF`), and build-time host paths are neutralized
via `-ffile-prefix-map` and compiled-in prefix macro rewrites.

Static linking passed full offline verification on macOS `15.0+` for both
`aarch64-apple-darwin` (native Apple Silicon) and `x86_64-apple-darwin`
(verified under Rosetta) with:

- Hardened Runtime enabled (`flags=0x10002(adhoc,runtime)` under local ad-hoc
  signing) and library validation intact (`validationDisabled: false`, no
  `com.apple.security.cs.disable-library-validation` entitlement).
- Zero non-system dynamic libraries (`otool -L` lists only
  `/usr/lib/libiconv.2.dylib`, `/usr/lib/libc++.1.dylib`, and
  `/usr/lib/libSystem.B.dylib`; no unused Apple frameworks are linked).
- Embedded offline coordinate reference database: `libspatial_extension.a`
  embeds `proj_db` (`8,302,592 B`) and registers SQLite `memvfs` for both
  `ST_Transform` and GDAL coordinate transforms. Verification runs inside a
  macOS Seatbelt profile (`apps/desktop/native/duckdb/offline.sb`) with
  `PROJ_NETWORK=OFF` and `PROJ_DATA` pointing to an empty directory, proving
  offline transforms succeed purely from the embedded `memvfs` database. The
  external `<kit>/share/proj/proj.db` (`8.04 MiB`) deliverable is retained in
  `kit.projData` for external consumers and validated independently with
  read-only SQLite `PRAGMA quick_check` and required CRS (`EPSG:4326`,
  `EPSG:3857`, `EPSG:2263`) checks.
- Pre-lockdown compile-time refusal of `INSTALL`, `LOAD`, and path-based
  `LOAD` of unselected extensions verified before `SET enable_external_access =
  false`, proving `DISABLE_EXTENSION_LOAD=ON` independently of filesystem
  lockdown.
- Separate GEOS static archives (`libgeos_c.a` and `libgeos.a`) preserved for
  LGPL-2.1-only relinking without rebuilding DuckDB, GDAL, or PROJ.

Because full static linking succeeded cleanly on both macOS architectures with
hardened runtime and library validation intact, Avandar Desktop does not rely
on dynamic spatial extension loading or a library-validation entitlement
exception.

## Source Provenance, Cache Layout, and Build Commands

All upstream source URLs, pinned commits/tags, SHA-256/SHA-512 digests,
licenses, and linked vendored notices live in
`apps/desktop/native/duckdb/inputs.json` and are summarized with full notices
in `apps/desktop/native/duckdb/NOTICE.md`. The canonical compiler, driver, and
prefix-hygiene build recipe lives in
`apps/desktop/native/duckdb/recipeHelpers.mjs`. The exact statically linked
extension list (`core_functions`, `icu`, `json`, `parquet`, `spatial`) and
disallowed optional extensions (`SKIP_EXTENSIONS`) are pinned in
`apps/desktop/native/duckdb/extensions.cmake`.

### Pinned Dependency Stack

| Component | Version | Ref / Commit | License | Role in Kit |
| --- | --- | --- | --- | --- |
| `duckdb` | `1.5.5` | `d8cdaa33fda8df955cc76ef58a280f68f4cd43fa` | MIT | Core engine + `core_functions`, `icu`, `json`, `parquet` (30 staged vendored notices) |
| `duckdb-spatial` | `eb1e57c9d92c` | `eb1e57c9d92c0f3f76eb03eaa52c315090f328cc` | MIT | Spatial SQL functions, geometry types, embedded `memvfs` `proj_db`, OGR/PROJ/GEOS bindings |
| `geos` | `3.14.2dev` (port `3.14.1`, CAPI `3.14.2dev-CAPI-1.20.5`) | `7db6f62d50221a7ccac91c329a9a4fe61d172a56` | LGPL-2.1-only | Geometry predicates and operations (`ST_Intersects`, `ST_Buffer`) |
| `gdal` | `3.8.5` | `v3.8.5` | MIT | Offline OGR vector drivers (41 offline drivers; `XLSX` off, network drivers off, plugin autoload off) |
| `proj` | `9.1.1` | `9.1.1` | MIT | Coordinate transformations (`ST_Transform`) and external `share/proj/proj.db` |
| `sqlite3` | `3.49.1` | `3490100` | Public Domain | Static SQLite required by PROJ `proj.db` and GDAL SQLite/GPKG drivers |
| `expat` | `2.7.3` | `R_2_7_3` | MIT | XML parsing for GDAL GML/KML/GPX/SVG vector drivers |
| `zlib` | `1.3.1` | `v1.3.1` | Zlib | Compression support for GDAL and DuckDB dependencies |

### Cache Directory Layout

By default, `apps/desktop/native/duckdb/build.mjs` caches verified tarballs and
published target kits under `.temp/desktop-duckdb/` (gitignored; override with
`--cache-dir`):

```text
<cache>/
  sources/
    duckdb-1.5.5.tar.gz
    duckdb-spatial-eb1e57c9d92c.tar.gz
    expat-2.7.3.tar.gz
    gdal-3.8.5.tar.gz
    geos-3.14.1.tar.gz
    proj-9.1.1.tar.gz
    sqlite-autoconf-3490100.tar.gz
    zlib-1.3.1.tar.gz
  <target>/
    1.5.5/
      <inputDigest>/
        kit.json
        include/
          duckdb.h
          duckdb.hpp
          duckdb_extension.h
          duckdb/...
        lib/
          libduckdb_static.a
          libduckdb_generated_extension_loader.a
          libcore_functions_extension.a
          libparquet_extension.a
          libjson_extension.a
          libicu_extension.a
          libspatial_extension.a
          libgdal.a
          libproj.a
          libgeos_c.a
          libgeos.a
          libexpat.a
          libsqlite3.a
          libz.a
        share/
          proj/
            proj.db
            ...
        licenses/
          duckdb.txt
          duckdb-spatial.txt
          expat.txt
          gdal.txt
          geos.txt
          proj.txt
          sqlite3.txt
          zlib.txt
          vendored/
            duckdb/
              alp.txt
              brotli.txt
              ...
              zstd.txt
            duckdb-spatial/
              protozero.txt
              shapelib.txt
              yyjson.txt
            gdal/
              avce00.txt
              cpl-recode.txt
              cpl-sha256.txt
              fast_float.txt
              json-c.txt
              libgeotiff.txt
              libjpeg12.txt
              libopencad.txt
              libtiff.txt
              mitab.txt
              pmtiles.txt
              shapelib.txt
            geos/
              nlohmann-json.txt
              ryu.txt
              ryu-apache2.txt
            proj/
              dropbox-nn.txt
              geodesic.txt
              lrucache11.txt
              nlohmann-json.txt
              patterson.txt
```

`inputDigest` is a SHA-256 hash over canonicalized JSON containing the schema
version, DuckDB version, target triple, target architecture/platform config,
macOS deployment target (`15.0`), compiler version, macOS SDK version, sorted
extensions list, build options, `extensions.cmake` SHA-256, combined
`recipeSha256` over `recipeHelpers.mjs`, `buildNativeKit.mjs`, and committed
notice files, and full sorted pinned source metadata (`sha256`, `sha512`,
`license`, `licenseFile`, and `vendoredNotices` including notice file digests).
All CMake and Ninja subprocesses run
under an allowlisted environment (`PATH`, `HOME`, `TMPDIR`, `LANG`,
`DEVELOPER_DIR` plus `MACOSX_DEPLOYMENT_TARGET`, `PKG_CONFIG_PATH`, and
`PKG_CONFIG_LIBDIR`) so ambient `CFLAGS`, `CXXFLAGS`, `LDFLAGS`, or search-path
variables cannot leak into compiled archives.

Each cold build uses an isolated per-invocation scratch directory
(`work-<digest12>-<pid>-<nonce>`), serializes same-key builds via a cache lock,
stages into a hidden `.staging-*` directory, computes `artifactDigest` across
all staged files, runs `validateKit` (verifying schema, `sdk` metadata,
extension allowlist, exact ordered `linkFlags`, complete 60-entry `licenses`
inventory, exact 14-archive inventory, path containment, `lipo -archs`
single-target architecture, `_duckdb_open` and extension loader symbols,
absence of `_RegisterOGRXLSX` in `libgdal.a`, exact GEOS CAPI string in
`libgeos_c.a`, and separate GEOS archive placement where `_GEOSversion` exists
only in `libgeos_c.a` and never in `libduckdb_static.a`,
`libspatial_extension.a`, or `libgdal.a`), runs the hardened sandboxed probe
verification, records `build: { durationMs, jobs, loadAverage }` in `kit.json`,
and publishes atomically via `rename`. Scratch directories are removed in
`finally` on both success and failure.

### Build and Verification Commands (macOS)

Prerequisites on macOS: Xcode Command Line Tools (`clang`, `clang++`, `lipo`,
`nm`, `otool`, `codesign`, `xcrun`), `cmake`, `ninja`, `python3`, `patch`, and
`node` (v22+). Builds ignore `/opt/homebrew` and `/usr/local` inside CMake so
only the pinned static dependencies are linked.

```sh
# 1. Cold build (downloads and SHA-256/SHA-512-verifies pinned tarballs once,
#    then builds offline and publishes kit.json)
node apps/desktop/native/duckdb/build.mjs --target aarch64-apple-darwin
node apps/desktop/native/duckdb/build.mjs --target x86_64-apple-darwin

# 2. Warm cached lookup with no network access and minimal PATH
NODE_BIN="$(command -v node)"
PATH=/usr/bin:/bin "$NODE_BIN" apps/desktop/native/duckdb/build.mjs \
  --target aarch64-apple-darwin --offline
PATH=/usr/bin:/bin "$NODE_BIN" apps/desktop/native/duckdb/build.mjs \
  --target x86_64-apple-darwin --offline

# 3. Compile, hardened-sign, and verify standalone C++ probe offline against
#    apps/desktop/native/duckdb/reference-1.5.5.json
node apps/desktop/native/duckdb/verify.mjs --target aarch64-apple-darwin
node apps/desktop/native/duckdb/verify.mjs --target x86_64-apple-darwin

# 4. Run all unit and live-kit behavioral test suites
node --test apps/desktop/native/duckdb/*.test.mjs
```

To regenerate the stock DuckDB `1.5.5` reference fixture (online, whenever
`apps/desktop/native/duckdb/probe.sql` intentionally changes):

```sh
node apps/desktop/native/duckdb/verify.mjs \
  --generate-reference \
  --out apps/desktop/native/duckdb/reference-1.5.5.json
```

## How Rust Links This Kit (Desktop Query Helper)

The desktop query helper is a standalone Rust binary spawned by the Tauri host
process. Its Cargo build script reads `<kit>/kit.json` (located via
`build.mjs --target <triple> --offline` or a pre-populated CI cache path) and
links the `duckdb` / `libduckdb-sys` crate statically against the kit.

### Crate Pinning and Feature Restriction

Pin the exact matching Rust binding version with default features disabled:

```toml
[dependencies]
duckdb = { version = "=1.10505.0", default-features = false }
```

Do **not** enable `bundled`, `bundled-cmake`, `json`, `parquet`, or `icu` Cargo
features on `duckdb` or `libduckdb-sys`. Those features pull in
`libduckdb-sys/bundled` (or `bundled-cmake`), compiling a non-spatial DuckDB
copy and silently ignoring the static spatial kit. All five extensions
(`core_functions`, `icu`, `json`, `parquet`, `spatial`) are already linked from
the kit's archives.

### Environment Variables and Cargo Directives

Configure `libduckdb-sys` (`1.10505.0`) to link the prebuilt
`libduckdb_static.a` (or `duckdb_static.lib` on Windows) without consulting
host `pkg-config`:

```sh
export DUCKDB_STATIC=1
export DUCKDB_NO_PKG_CONFIG=1
export DUCKDB_LIB_DIR="<kit>/lib"
export DUCKDB_INCLUDE_DIR="<kit>/include"
export MACOSX_DEPLOYMENT_TARGET=15.0
```

When `DUCKDB_STATIC=1` and `DUCKDB_NO_PKG_CONFIG=1` are set,
`libduckdb-sys` `1.10505.0` emits `cargo:rustc-link-search=<DUCKDB_LIB_DIR>`
and `cargo:rustc-link-lib=static=duckdb_static` automatically, resolving
`<kit>/lib/libduckdb_static.a` directly.

The query crate `apps/desktop/query` holds a library, the broker, and a binary,
the helper. Its `build.rs` verifies the kit beside `DUCKDB_LIB_DIR` and passes
`kit.linkFlags` to the helper binary only, in their exact order. The core
archive is not among them because `libduckdb-sys` already links it:

```rust
use std::{env, fs, path::Path};

let lib_dir = env::var("DUCKDB_LIB_DIR")?;
let kit_dir = Path::new(&lib_dir).parent().ok_or("not a kit")?;
let manifest = fs::read_to_string(kit_dir.join("kit.json"))?;
let kit: serde_json::Value = serde_json::from_str(&manifest)?;

// Each entry is an absolute archive path or a system library such as -lc++.
for flag in kit["linkFlags"].as_array().ok_or("no link flags")? {
    println!("cargo:rustc-link-arg-bins={}", flag.as_str().ok_or("not text")?);
}
```

Do not use `cargo:rustc-link-lib` here. In a package with a library and a
binary, Cargo attaches those archives to the library and passes them on to
every app that uses the broker.

Before it emits a flag, `build.rs` checks the kit's version, target, deployment
target, extensions and `artifactDigest`, that every archive is inside the kit,
and that `lipo` finds only the target CPU in it. The manifest and every archive
are Cargo rebuild inputs, so a changed kit relinks without a clean build. A kit
folder is named after its input digest: never replace `libduckdb_static.a`
inside one, because Cargo keeps the copy that `libduckdb-sys` already packed.

No Windows kit exists yet. `cargo check` for a Windows target passes without
one, and a real Windows link fails.

On macOS, `kit.linkFlags` expands in exact order to:

- Static archives: `duckdb_generated_extension_loader`,
  `core_functions_extension`, `parquet_extension`, `json_extension`,
  `icu_extension`, `spatial_extension`, `gdal`, `proj`, `geos_c`, `geos`,
  `expat`, `sqlite3`, `z`.
- System libraries: `-liconv` and `-lc++` (no `CoreFoundation` or
  `SystemConfiguration` frameworks).

Always keep `geos_c` immediately before `geos`, and `spatial_extension` before
`gdal`, `proj`, `geos_c`, `geos`, `expat`, `sqlite3`, and `z`.

### Runtime Environment and Session Lockdown

Because `libspatial_extension.a` embeds `proj_db` (`8,302,592 B`) via SQLite
`memvfs`, release packaging does **not** need to ship `<kit>/share/proj/`
(`8.04 MiB`) inside the desktop application bundle for offline `ST_Transform`
or GDAL coordinate queries (saving `8.04 MiB` per architecture unless a future
consumer explicitly requires external PROJ grid files).

Before opening a DuckDB database in the query helper process:

1. Set `PROJ_NETWORK=OFF` and point `PROJ_DATA` at an empty read-only directory
   (or omit external `share/proj/`), so PROJ never attempts network grid
   fetches or reads host directories.
2. Unset `DUCKDB_EXTENSION_DIRECTORY`, `DUCKDB_HOME`, `XDG_CACHE_HOME`,
   `XDG_DATA_HOME`, `XDG_CONFIG_HOME`, `PROJ_LIB`, `PROJ_DEBUG`, `GDAL_DATA`,
   `DYLD_*`, and proxy environment variables so host state cannot divert
   runtime resolution.
3. Configure DuckDB before accepting queries:
   - `allow_community_extensions = false`
   - `allow_unsigned_extensions = false`
   - `autoinstall_known_extensions = false`
   - `autoload_known_extensions = false`
4. After registering any authorized local data sources, lock the session:
   - `SET enable_external_access = false`
   - `SET lock_configuration = true`

### Isolating Static SQLite from `rusqlite`

`libproj.a` and `libgdal.a` require the kit's static `libsqlite3.a`, compiled
with `SQLITE_ENABLE_COLUMN_METADATA=1`, `SQLITE_USE_URI=1`,
`SQLITE_TEMP_STORE=3`, `SQLITE_ENABLE_RTREE=1`, and
`SQLITE_ENABLE_UNLOCK_NOTIFY=1`. Meanwhile, the Tauri host application
(`apps/desktop/src-tauri/Cargo.toml`) links `rusqlite` with
`features = ["bundled"]`, which compiles and statically links its own
`libsqlite3-sys`.

Do not link the native DuckDB kit into the `avandar-desktop` Tauri host binary:
combining both static SQLite archives in one executable causes duplicate
`_sqlite3_*` linker symbol collisions or silent compile-flag mismatches. Keep
the DuckDB + spatial kit strictly inside the separate desktop query helper
binary, which isolates the two SQLite copies into separate OS processes and
allows clean helper termination on query cancellation or memory limits.

## LGPL-2.1-only GEOS Rebuild and Relink Instructions

GEOS (`3.14.2dev`, spatial port label `3.14.1`, CAPI `3.14.2dev-CAPI-1.20.5`)
is licensed under `LGPL-2.1-only`. Every kit preserves `libgeos_c.a` and
`libgeos.a` as standalone archives, and `validateKit` rejects any kit where
`_GEOSversion` appears in `libduckdb_static.a`, `libspatial_extension.a`, or
`libgdal.a`. Any user or integrator can compile a modified or updated
ABI-compatible GEOS from source and relink the probe or desktop query helper
without rebuilding DuckDB, GDAL, PROJ, Expat, SQLite, or zlib.

### Step 1: Obtain and Verify GEOS Source

Use the cached pinned tarball at `.temp/desktop-duckdb/sources/geos-3.14.1.tar.gz`
(or download from `apps/desktop/native/duckdb/inputs.json`) and verify its
SHA-256 digest before applying modifications:

```sh
shasum -a 256 .temp/desktop-duckdb/sources/geos-3.14.1.tar.gz
# Expected:
# 6fa7784fa295e9577ecf29299c9084803e971d1fb259d475e26fc2cec72b2d9c

mkdir -p /tmp/geos-relink/src
tar -xzf .temp/desktop-duckdb/sources/geos-3.14.1.tar.gz -C /tmp/geos-relink/src
GEOS_SRC="$(find /tmp/geos-relink/src -mindepth 1 -maxdepth 1 -type d | head -n 1)"
```

Apply any desired GEOS source changes inside `$GEOS_SRC`.

### Step 2: Rebuild Only GEOS as Static Archives

Build for `arm64` (`aarch64-apple-darwin`) or `x86_64` (`x86_64-apple-darwin`)
matching the target kit, using the same flags as `makeGeosCmakeArgs` in
`apps/desktop/native/duckdb/recipeHelpers.mjs`:

```sh
OSX_ARCH="arm64" # or "x86_64"
WORK_DIR="/tmp/geos-relink"
SDK_PATH="$(xcrun --show-sdk-path)"
CC_PATH="$(xcrun --find clang)"
CXX_PATH="$(xcrun --find clang++)"
NINJA_PATH="$(which ninja)"

MACOSX_DEPLOYMENT_TARGET=15.0 cmake \
  -S "$GEOS_SRC" \
  -B "$WORK_DIR/build" \
  -G Ninja \
  -DCMAKE_MAKE_PROGRAM="$NINJA_PATH" \
  -DCMAKE_C_COMPILER="$CC_PATH" \
  -DCMAKE_CXX_COMPILER="$CXX_PATH" \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
  -DCMAKE_OSX_ARCHITECTURES="$OSX_ARCH" \
  -DCMAKE_OSX_DEPLOYMENT_TARGET=15.0 \
  -DCMAKE_OSX_SYSROOT="$SDK_PATH" \
  -DCMAKE_INSTALL_PREFIX="$WORK_DIR/install" \
  -DCMAKE_PREFIX_PATH="$WORK_DIR/install" \
  -DCMAKE_IGNORE_PREFIX_PATH="/opt/homebrew;/usr/local" \
  -DCMAKE_FIND_USE_SYSTEM_ENVIRONMENT_PATH=OFF \
  -DCMAKE_FIND_FRAMEWORK=LAST \
  -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
  -DBUILD_SHARED_LIBS=OFF \
  -DCMAKE_C_FLAGS="-ffile-prefix-map=$WORK_DIR=/duckdb-kit" \
  -DCMAKE_CXX_FLAGS="-ffile-prefix-map=$WORK_DIR=/duckdb-kit" \
  -DBUILD_ASTYLE=OFF \
  -DBUILD_DOCUMENTATION=OFF \
  -DBUILD_GEOSOP=OFF \
  -DBUILD_TESTING=OFF \
  -DBUILD_BENCHMARKS=OFF

cmake --build "$WORK_DIR/build" --parallel
cmake --install "$WORK_DIR/build"
```

This produces `/tmp/geos-relink/install/lib/libgeos_c.a` and
`/tmp/geos-relink/install/lib/libgeos.a`.

### Step 3: Relink and Verify the Probe Binary

Pass the replacement GEOS directory (or individual archive path) to
`apps/desktop/native/duckdb/relink.mjs`:

```sh
node apps/desktop/native/duckdb/relink.mjs \
  --target aarch64-apple-darwin \
  --geos /tmp/geos-relink/install/lib \
  --out /tmp/geos-relink/probe-relinked

# Inspect verified GEOS linkage provenance directly from the signed binary
node apps/desktop/native/duckdb/relink.mjs \
  --inspect /tmp/geos-relink/probe-relinked
```

`relink.mjs` validates the base kit with `validateKit` before linking, prints
sanitized JSON to stdout (omitting absolute paths and reporting `outputName`,
`outputSpecified`, and `provenance`: pass `--out <path>` when you need the
relinked binary at a fixed location), and performs five checks automatically
before returning:

1. Verifies the replacement GEOS archives match the kit's target Mach-O
   architecture (`lipo -archs`) and define `_GEOSversion` and C++ GEOS symbols.
2. Substitutes the replacement `libgeos_c.a` and/or `libgeos.a` into
   `kit.linkFlags`, links `probe.cpp` with `-Wl,-u,_GEOSversion`,
   `-Wl,-map,<map>`, and `-Wl,-sectcreate,__TEXT,__geos_prov,<provenance>`, and
   parses the Apple `ld` link map to confirm zero object files came from the
   replaced original kit GEOS archive and `_GEOSversion` resolved from the
   replacement `libgeos_c.a`.
3. Signs the rebuilt probe with hardened runtime
   (`codesign --force --sign - --options runtime`) and confirms library
   validation remains enabled.
4. Verifies `linkedGeos(rebuilt)` directly from the signed Mach-O binary (no
   sidecar file): checks strict `codesign --verify --strict`, zero non-system
   dylibs, static GEOS symbols via `nm`, embedded `__TEXT,__geos_prov`, and an
   exact match between the recorded `GEOS_CAPI_VERSION` string and the live
   null-terminated string inside `__TEXT,__cstring`.
5. Executes the rebuilt binary offline inside `offline.sb` via
   `runSignedProbeVerification` and verifies all spatial queries, compile-time
   extension lockdown denials, absence of GDAL `XLSX`, and exact
   `kit.extensions` preservation.

### Step 4: Relink the Rust Desktop Query Helper

Set `AVANDAR_QUERY_GEOS_LIB_DIR` to the absolute path of the folder that holds
the replacement `libgeos_c.a` and `libgeos.a`. The query crate's `build.rs`
links those two archives in place of the kit's own and still verifies the rest
of the kit, so DuckDB, GDAL and PROJ are not rebuilt:

```sh
export DUCKDB_STATIC=1 DUCKDB_NO_PKG_CONFIG=1 MACOSX_DEPLOYMENT_TARGET=15.0
export DUCKDB_LIB_DIR="<kit>/lib" DUCKDB_INCLUDE_DIR="<kit>/include"
AVANDAR_QUERY_GEOS_LIB_DIR=/tmp/geos-relink/install/lib cargo build --release \
  --manifest-path apps/desktop/query/Cargo.toml --target aarch64-apple-darwin
```

Then re-sign the rebuilt helper binary with hardened runtime
(`codesign --force --sign - --options runtime <helper-binary>`) for local
execution, or with your own Apple Developer ID certificate for distribution.

## Component-and-Version Reproducibility

Two clean builds from the same pinned source archives are verified by comparing
both their declared manifest metadata and their on-disk compiled archive
inventories rather than signed Mach-O file bytes or `artifactDigest`. Signed
Mach-O binaries contain code-signature metadata that differs across signing
runs, and static archives can embed archive member timestamps across clean
build directories.

`compareCleanBuilds(kitA, kitB)` in `apps/desktop/native/duckdb/relink.mjs`
validates both kits and compares:

- **Manifest inventory:** `version` (`1.5.5`), `target`,
  `sdk.deploymentTarget` (`15.0`), sorted `extensions` (`core_functions`,
  `icu`, `json`, `parquet`, `spatial`), sorted 14 `staticArchives` basenames,
  and all 60 `(name, version, license)` notice records from `kit.licenses`
  (ignoring non-functional `kit.build` timing metadata).
- **On-disk artifact inventory (`getArtifactInventoryFromKit`):**
  - Exact `ar -t` member object lists (excluding `__.SYMDEF*`) across all 14
    static archives on disk.
  - Embedded version strings extracted via `strings -a` from the compiled
    archives (`libduckdb_static.a`, `libgeos_c.a`, `libgdal.a`, `libproj.a`,
    `libsqlite3.a`, `libexpat.a`, `libz.a`).
  - Defined extension loader C++ classes via `nm -g --defined-only` on
    `libduckdb_generated_extension_loader.a`.
  - Cross-check confirming each kit's declared `geos` version in `kit.licenses`
    matches the embedded `libgeos_c.a` CAPI string prefix
    (`${declaredVersion}-CAPI-`), rejecting stale labels even when both kits
    share them.

To prove repeatability across two clean builds from the same verified source
archives:

```sh
# Copy verified sources into two clean cache directories and run offline builds
node apps/desktop/native/duckdb/build.mjs \
  --target aarch64-apple-darwin --cache-dir /tmp/clean-cache-a --offline
node apps/desktop/native/duckdb/build.mjs \
  --target aarch64-apple-darwin --cache-dir /tmp/clean-cache-b --offline

# Compare both manifests and on-disk archive inventories
node apps/desktop/native/duckdb/relink.mjs \
  --compare /tmp/clean-cache-a/aarch64-apple-darwin/1.5.5/<digest>/kit.json \
            /tmp/clean-cache-b/aarch64-apple-darwin/1.5.5/<digest>/kit.json
```

The command exits `0` and prints `"matches": true` when both clean builds
declare and contain identical component inventories, archive members, extension
loader classes, and verified embedded library versions.

## Install-Independent Windows x64 MSVC Recipe

Target triple: `x86_64-pc-windows-msvc` (`DUCKDB_EXPLICIT_PLATFORM=windows_amd64`).

> **Verification scope:** This Windows recipe and the checked
> `apps/desktop/native/duckdb/patches/duckdb-msvc-runtime-library.patch` file
> are structurally verified locally against the pinned source tarballs,
> `apps/desktop/native/duckdb/extensions.cmake`,
> `duckdb-spatial/CMakeLists.txt`, and every patch in
> `duckdb-spatial/vcpkg_ports/`. Native execution, `dumpbin /directives` CRT
> inspection, and `probe.exe` verification run on Windows CI runners.

### Prerequisites (No vcpkg or Network Access During Build)

Run inside a **Visual Studio 2022 x64 Native Tools PowerShell** (after
importing `vcvars64.bat` / `Enter-VsDevShell -Arch amd64`):

- Visual Studio 2022 Build Tools (MSVC `cl.exe`, `lib.exe`, `link.exe`,
  `dumpbin.exe`, Windows 10/11 SDK)
- CMake `>= 3.24` and Ninja
- Python 3
- `sqlite3.exe` (host CLI used by PROJ during build to generate `proj.db`)
- `patch.exe` and `tar.exe` (Git for Windows `usr/bin` plus Windows `bsdtar`)
- The 8 verified source tarballs from `apps/desktop/native/duckdb/inputs.json`
  pre-downloaded into `<cache>\sources\` and verified against their SHA-256 and
  SHA-512 digests before building offline

### Common CMake Flags and Explicit Tool Resolution

Because `-DCMAKE_FIND_USE_SYSTEM_ENVIRONMENT_PATH=OFF` disables system `PATH`
probing inside CMake, resolve the Ninja, MSVC compiler, Python, and SQLite
tool paths explicitly inside the initialized Visual Studio 2022 x64 Native
Tools shell before configuring. All 8 components share the dynamic MSVC Release
CRT (`/MD`, `MultiThreadedDLL`) to match Rust's default
`x86_64-pc-windows-msvc` target and `duckdb-spatial`'s `MD.lib` Expat discovery
rule, while linking all third-party libraries statically
(`-DBUILD_SHARED_LIBS=OFF`):

```powershell
$Deps = "C:\duckdb-build\deps"
$NinjaPath = (Get-Command ninja.exe -ErrorAction Stop).Source
$ClPath = (Get-Command cl.exe -ErrorAction Stop).Source
$PythonPath = (Get-Command python.exe -ErrorAction Stop).Source
$SqlitePath = (Get-Command sqlite3.exe -ErrorAction Stop).Source

$CommonArgs = @(
  "-G", "Ninja",
  "-DCMAKE_MAKE_PROGRAM=$NinjaPath",
  "-DCMAKE_C_COMPILER=$ClPath",
  "-DCMAKE_CXX_COMPILER=$ClPath",
  "-DCMAKE_BUILD_TYPE=Release",
  "-DCMAKE_POLICY_VERSION_MINIMUM=3.5",
  "-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreadedDLL",
  "-DCMAKE_INSTALL_PREFIX=$Deps",
  "-DCMAKE_PREFIX_PATH=$Deps",
  "-DCMAKE_FIND_USE_SYSTEM_ENVIRONMENT_PATH=OFF",
  "-DBUILD_SHARED_LIBS=OFF"
)
```

### Dependency Build Order and Patches

Extract all 8 verified archives into `C:\duckdb-build\src\<name>` and set
`$SpatialPorts = "C:\duckdb-build\src\duckdb-spatial\vcpkg_ports"`:

1. **zlib `1.3.1`:**
   Configure with `$CommonArgs`, `-DZLIB_BUILD_EXAMPLES=OFF`,
   `-DSKIP_INSTALL_FILES=ON`, build, and install. Stage `$Deps\lib\zlibstatic.lib`
   (and copy to `$Deps\lib\zlib.lib` if needed by downstream `FindZLIB`). Remove
   any `zlib*.dll` produced in `$Deps\bin`.
2. **expat `2.7.3`:**
   Configure `<src>/expat` (or root `CMakeLists.txt`) with `$CommonArgs`,
   `-DEXPAT_BUILD_EXAMPLES=OFF`, `-DEXPAT_BUILD_TESTS=OFF`,
   `-DEXPAT_BUILD_TOOLS=OFF`, `-DEXPAT_BUILD_DOCS=OFF`,
   `-DEXPAT_SHARED_LIBS=OFF`, `-DEXPAT_MSVC_STATIC_CRT=OFF`. Produces
   `$Deps\lib\libexpatMD.lib` (matched by `duckdb-spatial/CMakeLists.txt`'s
   `CMAKE_FIND_LIBRARY_SUFFIXES` addition of `MD.lib`).
3. **sqlite3 `3.49.1`:**
   Apply `$SpatialPorts\sqlite3\add-config-include.patch`. Copy
   `$SpatialPorts\sqlite3\CMakeLists.txt` and `sqlite3.pc.in` into the SQLite
   source root. Write `sqlite3-vcpkg-config.h` with `#define SQLITE_API`,
   `SQLITE_ENABLE_UNLOCK_NOTIFY 1`, `SQLITE_ENABLE_RTREE 1`,
   `SQLITE_ENABLE_COLUMN_METADATA 1`, and `SQLITE_OS_WIN 1`. Configure with
   `$CommonArgs`, `-DSQLITE3_SKIP_TOOLS=ON`, `-DPKGCONFIG_VERSION=3.49.1`,
   build, install, and copy `$SpatialPorts\sqlite3\sqlite3-config.in.cmake` to
   `$Deps\share\unofficial-sqlite3\unofficial-sqlite3-config.cmake`. Produces
   `$Deps\lib\sqlite3.lib`.
4. **geos `3.14.2dev` (port `3.14.1`, LGPL-2.1-only, kept separate):**
   Configure with `$CommonArgs`, `-DBUILD_ASTYLE=OFF`,
   `-DBUILD_DOCUMENTATION=OFF`, `-DBUILD_GEOSOP=OFF`, `-DBUILD_TESTING=OFF`,
   `-DBUILD_BENCHMARKS=OFF`, build, and install. Produces separate
   `$Deps\lib\geos_c.lib` and `$Deps\lib\geos.lib`.
5. **proj `9.1.1`:**
   Apply three patches from `$SpatialPorts\proj\`:
   `fix-proj4-targets-cmake.patch`, `remove-doc.patch`, and
   `fix-win-output-name.patch` (keeps output filename `proj.lib` without an ABI
   suffix). Configure with `$CommonArgs`, `-DNLOHMANN_JSON_ORIGIN=internal`,
   `-DENABLE_CURL=OFF`, `-DENABLE_TIFF=OFF`, `-DBUILD_APPS=OFF`,
   `-DBUILD_TESTING=OFF`, `-DEXE_SQLITE3=$SqlitePath`, build, and install.
   Produces `$Deps\lib\proj.lib` and `$Deps\share\proj\proj.db`.
6. **gdal `3.8.5`:**
   Apply six patches from `$SpatialPorts\gdal\`:
   `find-link-libraries.patch`, `fix-gdal-target-interfaces.patch`,
   `target-is-valid.patch`, `duckdb_gdal_json.patch`,
   `duckdb_gdal_remove_filehandler.patch`, and
   `duckdb_gdal_windows_static.patch` (sets static library `/machine:x64` for
   `AMD64`). Replace `__has_include("absl/strings/string_view.h")` with `(0)`
   in `ogr/ogrsf_frmts/flatgeobuf/flatbuffers/base.h`. Configure with
   `$CommonArgs`, `-DBUILD_DOCS=OFF`, `-DBUILD_TESTING=OFF`, `-DBUILD_APPS=OFF`,
   `-DBUILD_PYTHON_BINDINGS=OFF`, `-DGDAL_AUTOLOAD_PLUGINS=OFF`,
   `-DGDAL_USE_EXTERNAL_LIBS=OFF`, `-DGDAL_USE_INTERNAL_LIBS=ON`,
   `-DGDAL_USE_ZLIB=ON`, `-DGDAL_USE_ZLIB_INTERNAL=OFF`, `-DGDAL_USE_PNG=OFF`,
   `-DGDAL_USE_PNG_INTERNAL=OFF`, `-DGDAL_USE_JPEG=OFF`,
   `-DGDAL_USE_JPEG_INTERNAL=OFF`, `-DGDAL_USE_GIF=OFF`,
   `-DGDAL_USE_GIF_INTERNAL=OFF`, `-DGDAL_USE_QHULL=OFF`,
   `-DGDAL_USE_QHULL_INTERNAL=OFF`, `-DGDAL_USE_LERC=OFF`,
   `-DGDAL_USE_LERC_INTERNAL=OFF`, `-DGDAL_USE_GEOS=ON`,
   `-DGDAL_USE_SQLITE3=ON`, `-DGDAL_USE_EXPAT=ON`, `-DGDAL_USE_ICONV=OFF`,
   `-DGDAL_USE_CURL=OFF`, `-DGDAL_USE_OPENSSL=OFF`, `-DGDAL_USE_ARROW=OFF`,
   `-DGDAL_USE_HDF5=OFF`, `-DGDAL_USE_LIBKML=OFF`,
   `-DCMAKE_DISABLE_FIND_PACKAGE_Arrow=ON`,
   `-DCMAKE_DISABLE_FIND_PACKAGE_HDF5=ON`,
   `-DACCEPT_MISSING_SQLITE3_RTREE=ON`,
   `-DACCEPT_MISSING_SQLITE3_MUTEX_ALLOC=ON`,
   `-DGDAL_BUILD_OPTIONAL_DRIVERS=OFF`, `-DOGR_BUILD_OPTIONAL_DRIVERS=OFF`,
   `-DOGR_ENABLE_DRIVER_XLSX=OFF`, the 41 offline `OGR_ENABLE_DRIVER_*=ON`
   flags matching `apps/desktop/native/duckdb/recipeHelpers.mjs`, the 7 network
   `OGR_ENABLE_DRIVER_*=OFF` flags, and explicit `ZLIB_*`, `EXPAT_*`, and
   `SQLite3_*` paths inside `$Deps`. Produces `$Deps\lib\gdal.lib`.
7. **duckdb `1.5.5` + `duckdb-spatial`:**
   Apply the checked Windows CRT patch
   `apps/desktop/native/duckdb/patches/duckdb-msvc-runtime-library.patch` to
   `<src>\duckdb` (`patch -p1 -N -i <repo>\apps\desktop\native\duckdb\patches\duckdb-msvc-runtime-library.patch`).
   Upstream DuckDB `CMakeLists.txt` line 62 otherwise unconditionally sets
   `CMAKE_MSVC_RUNTIME_LIBRARY` to `MultiThreaded` (`/MT`), shadowing
   `-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreadedDLL` (`/MD`). Apply DuckDB's
   release patch
   `<duckdb-src>\.github\patches\extensions\spatial\0001-reset-storage.patch` to
   `duckdb-spatial`. Configure DuckDB with `$CommonArgs`,
   `-DPython3_EXECUTABLE=$PythonPath`,
   `-DOVERRIDE_GIT_DESCRIBE=v1.5.5-0-gd8cdaa33fd`,
   `-DDUCKDB_EXPLICIT_PLATFORM=windows_amd64`,
   `-DDUCKDB_EXTENSION_CONFIGS=<repo>\apps\desktop\native\duckdb\extensions.cmake`,
   `-DDUCKDB_SPATIAL_SOURCE_DIR=<src>\duckdb-spatial`,
   `-DDUCKDB_SPATIAL_EXTENSION_VERSION=eb1e57c9d92c0f3f76eb03eaa52c315090f328cc`,
   `-DBUILD_MAIN_DUCKDB_LIBRARY=ON`,
   `-DEXTENSION_STATIC_BUILD=ON`,
   `-DDISABLE_EXTENSION_LOAD=ON`,
   `-DBUILD_SHELL=OFF`,
   `-DBUILD_UNITTESTS=OFF`,
   `-DSPATIAL_USE_GEOS=ON`,
   `-DSPATIAL_USE_NETWORK=OFF`, plus `ZLIB_*` and `EXPAT_*` paths in `$Deps`.
   Build the 7 targets: `duckdb_static`, `duckdb_generated_extension_loader`,
   `core_functions_extension`, `parquet_extension`, `json_extension`,
   `icu_extension`, and `spatial_extension`.

### Windows Kit Packaging Layout

Stage outputs into `<cache>\x86_64-pc-windows-msvc\1.5.5\<inputDigest>\` with
the same manifest schema as macOS:

- `include/`: `duckdb.h`, `duckdb.hpp`, `duckdb_extension.h`, `duckdb/`
- `lib/`: `duckdb_static.lib` (preserved verbatim so `libduckdb-sys` `1.10505.0`
  resolves `static=duckdb_static`), `duckdb_generated_extension_loader.lib`,
  `core_functions_extension.lib`, `parquet_extension.lib`,
  `json_extension.lib`, `icu_extension.lib`, `spatial_extension.lib`,
  `gdal.lib`, `proj.lib`, `geos_c.lib`, `geos.lib`, `libexpatMD.lib`,
  `sqlite3.lib`, `zlibstatic.lib`
- `share/proj/`: `proj.db` and support tables
- `licenses/`: all 8 top-level notices plus all 54 vendored notices (62 total)
  under `licenses/vendored/`
- `kit.json`: `target: "x86_64-pc-windows-msvc"`,
  `library: "<kit>\\lib\\duckdb_static.lib"`, and `linkFlags` listing the 13
  transitive `.lib` files followed by Windows system libraries
  (`wbemuuid.lib`, `ws2_32.lib`, `rstrtmgr.lib`, `ole32.lib`, `shell32.lib`,
  `advapi32.lib`, `bcrypt.lib`, `crypt32.lib`)

### Pre-Link Windows CRT Uniformity Check

Before linking `probe.exe` or the Rust query helper on Windows CI, inspect all
14 expected staged `.lib` archives with `dumpbin /directives` to confirm every
archive exists, `dumpbin` succeeds, zero objects request static or debug CRT
directives (`LIBCMT`, `LIBCMTD`, `MSVCRTD`) or non-`MD_DynamicRelease`
`RuntimeLibrary` records (`MT`, `MTd`, `MDd`), and every archive carries
positive dynamic Release CRT (`MSVCRT`) evidence:

```powershell
$ExpectedArchives = @(
  "duckdb_static.lib",
  "duckdb_generated_extension_loader.lib",
  "core_functions_extension.lib",
  "parquet_extension.lib",
  "json_extension.lib",
  "icu_extension.lib",
  "spatial_extension.lib",
  "gdal.lib",
  "proj.lib",
  "geos_c.lib",
  "geos.lib",
  "libexpatMD.lib",
  "sqlite3.lib",
  "zlibstatic.lib"
)

foreach ($archiveName in $ExpectedArchives) {
  $archivePath = Join-Path "$Kit\lib" $archiveName
  if (-not (Test-Path $archivePath)) {
    throw "Missing expected Windows static archive: $archiveName"
  }
  $directives = dumpbin /directives $archivePath | Out-String
  if ($LASTEXITCODE -ne 0) {
    throw "dumpbin /directives failed for $archiveName (exit $LASTEXITCODE)"
  }
  if ($directives -match '(?i)/DEFAULTLIB:"?(?:LIBCMT|LIBCMTD|MSVCRTD)(?:\.lib)?"?') {
    throw "Forbidden static or debug CRT directive detected in $archiveName; verify duckdb-msvc-runtime-library.patch was applied."
  }
  if ($directives -match '(?i)/FAILIFMISMATCH:"?RuntimeLibrary=(?:MT|MTd|MDd)[^"\s]*"?') {
    throw "Conflicting RuntimeLibrary directive detected in $archiveName; expected MD_DynamicRelease."
  }
  if ($directives -notmatch '(?i)/DEFAULTLIB:"?MSVCRT(?:\.lib)?"?') {
    throw "Missing dynamic Release CRT (/DEFAULTLIB:MSVCRT) directive in $archiveName."
  }
}
```

### Windows Probe Compilation and Offline Verification

Static Windows C and C++ consumers linking `duckdb_static.lib` must define
`DUCKDB_STATIC_BUILD` (`/DDUCKDB_STATIC_BUILD`) so DuckDB headers do not emit
`__declspec(dllimport)` declarations.

```powershell
cl.exe /nologo /std:c++17 /O2 /EHsc /MD /DDUCKDB_STATIC_BUILD `
  /I"$Kit\include" `
  apps\desktop\native\duckdb\probe.cpp `
  "$Kit\lib\duckdb_static.lib" `
  "$Kit\lib\duckdb_generated_extension_loader.lib" `
  "$Kit\lib\core_functions_extension.lib" `
  "$Kit\lib\parquet_extension.lib" `
  "$Kit\lib\json_extension.lib" `
  "$Kit\lib\icu_extension.lib" `
  "$Kit\lib\spatial_extension.lib" `
  "$Kit\lib\gdal.lib" `
  "$Kit\lib\proj.lib" `
  "$Kit\lib\geos_c.lib" `
  "$Kit\lib\geos.lib" `
  "$Kit\lib\libexpatMD.lib" `
  "$Kit\lib\sqlite3.lib" `
  "$Kit\lib\zlibstatic.lib" `
  wbemuuid.lib ws2_32.lib rstrtmgr.lib ole32.lib shell32.lib advapi32.lib bcrypt.lib crypt32.lib `
  /Fe:C:\duckdb-build\probe.exe

# Confirm only Windows OS DLLs and MSVC CRT DLLs are imported (no third-party DLLs)
dumpbin /dependents C:\duckdb-build\probe.exe

# Run with clean profile, empty PROJ_DATA (proving embedded memvfs proj_db),
# and compare JSON stdout against apps/desktop/native/duckdb/reference-1.5.5.json
New-Item -ItemType Directory -Force -Path "C:\duckdb-build\empty-home", "C:\duckdb-build\empty-proj" | Out-Null
Set-Content -Path "C:\duckdb-build\dummy.duckdb_extension" -Value "not-a-valid-extension"
$env:USERPROFILE = "C:\duckdb-build\empty-home"
$env:PROJ_DATA = "C:\duckdb-build\empty-proj"
$env:PROJ_NETWORK = "OFF"
C:\duckdb-build\probe.exe `
  --sql apps\desktop\native\duckdb\probe.sql `
  --parquet C:\duckdb-build\fixture.parquet `
  --dummy-ext C:\duckdb-build\dummy.duckdb_extension
```

## Measured Size and Build-Time Analysis

All static-kit numbers below were **measured** on a 16-core Apple Silicon macOS
host (`Apple clang version 21.0.0`, macOS SDK `26.4`, deployment target `15.0`)
using two clean offline cold builds per architecture. Subsequent clean offline
rebuilds after expanding the staged notice inventory to 62 files (8 top-level
plus 54 vendored) and switching prefix mapping to `CMAKE_PROJECT_INCLUDE`
completed in `376.9 s` (`376,907 ms`, load `437.12`) on `aarch64-apple-darwin`
and `506.7 s` (`506,693 ms`, load `242.31`) on `x86_64-apple-darwin`, producing
byte-identical `lib/` archive sizes and identical 14-archive `ar -t` object
member sets, extension loader classes, and embedded library versions against the
two-cold-build repeatability baseline. Because the host carried concurrent
multi-process load during these runs (1-minute load average recorded alongside
each `kit.build.durationMs`), cold wall times reflect contended conditions while
archive and binary byte counts remain deterministic. Stock DuckDB `1.5.5`
dynamic-fallback baseline sizes were measured directly on this host, while
genuinely unmeasured fallback timings remain labeled **Estimated**.

### Build and Verification Timings (Measured)

| Metric | `aarch64-apple-darwin` (Native) | `x86_64-apple-darwin` (Rosetta) | Status |
| --- | --- | --- | --- |
| Cold full kit build 1 (`kit.build.durationMs`) | `839.7 s` (`839,708 ms`, `jobs=16`, load `87.62`) | `1,034.4 s` (`1,034,388 ms`, `jobs=16`, load `304.66`) | Measured |
| Cold full kit build 2 (`kit.build.durationMs`) | `659.0 s` (`659,014 ms`, `jobs=16`, load `567.66`) | `560.7 s` (`560,655 ms`, `jobs=16`, load `367.75`) | Measured |
| Warm cache hit validation (`PATH=/usr/bin:/bin`, offline) | `2,551.59 ms` | `2,914.55 ms` | Measured |
| Probe compile + link (`compileProbe`) | `8,647.64 ms` | `9,825.95 ms` | Measured |
| Hardened runtime ad-hoc sign + inspect (`signAndInspectProbe`) | `303.14 ms` | `410.57 ms` | Measured |
| Sandboxed offline probe wall execution (`sandbox-exec`) | `927.94 ms` | `46,921.39 ms` (Rosetta) | Measured |
| Probe internal SQL workload total | `78.99 ms` | `263.56 ms` | Measured |
| Full `verifyKit` end-to-end duration | `10,756.17 ms` | `58,007.46 ms` | Measured |
| GEOS relink + hardened sign + offline verify (`relink`) | `17,614.55 ms` (full `relink.test.mjs` suite incl. GEOS source build: `132.85 s`) | N/A (same link flow) | Measured (`arm64`) |
| Max numeric difference vs. stock DuckDB `1.5.5` | `0` | `1.37e-9` (tolerance `1e-3`) | Measured |
| Isolated Rust `duckdb = "=1.10505.0"` linkage smoke check | Passed (`74.15 MiB` signed, `minos 15.0`, `v1.5.5`, 5 extensions, offline `ST_Transform` + `ST_Buffer` in `offline.sb`) | Passed (`77.45 MiB` signed, `minos 15.0`, `v1.5.5`, 5 extensions, offline `ST_Transform` + `ST_Buffer` via Rosetta in `offline.sb`) | Measured |

Note on the Rust `duckdb = "=1.10505.0"` smoke check: the isolated Cargo crate
compiled and linked cleanly on both macOS architectures using the exact
`Cargo.toml`, `build.rs`, and environment variables documented above. Its
`otool -L` output lists zero non-system dylibs and zero `SystemConfiguration`
references: only `/usr/lib/libiconv.2.dylib`, `/usr/lib/libc++.1.dylib`,
`/usr/lib/libSystem.B.dylib`, and Apple's system
`/System/Library/Frameworks/CoreFoundation.framework/Versions/A/CoreFoundation`
(pulled transitively by the Rust `duckdb` crate via
`arrow -> chrono -> iana-time-zone -> core-foundation-sys`, whereas the C++
probe linked directly against the static kit links zero frameworks).

### Kit, Archive, Map/Projection Data, and Binary Sizes (Measured)

Shared verified source archive cache (`.temp/desktop-duckdb/sources/`):
`178,168,964` bytes (`169.92 MiB`; `170 MiB` APFS disk usage).

| Artifact | `aarch64-apple-darwin` | `x86_64-apple-darwin` | Notes |
| --- | --- | --- | --- |
| Total cached kit directory (apparent / APFS `du -sh`) | `150.15 MiB` (`157,448,485 B`) / `154M` | `154.23 MiB` (`161,722,062 B`) / `163M` | Build cache only, not shipped verbatim |
| `lib/` (14 static archives combined) | `136.42 MiB` (`143,041,648 B`) | `140.49 MiB` (`147,315,304 B`) | Link inputs (`libduckdb_static.a` + 13 transitive) |
| `include/` (DuckDB headers) | `5.43 MiB` (`5,689,624 B`) | `5.43 MiB` (`5,689,624 B`) | Compile-time only |
| `share/proj/` (optional external PROJ data dir) | `8.04 MiB` (`8,433,594 B`) | `8.04 MiB` (`8,433,594 B`) | Optional; `ST_Transform` uses embedded `memvfs` `proj_db` |
| `share/proj/proj.db` (external CRS SQLite database) | `7.92 MiB` (`8,302,592 B`) | `7.92 MiB` (`8,302,592 B`) | Validated via SQLite `PRAGMA quick_check` + CRS query |
| `licenses/` (8 top-level + 54 vendored notices, 62 total) | `251.40 KiB` (`257,433 B`) | `251.40 KiB` (`257,433 B`) | Shipped with app notices |
| Pre-sign standalone probe binary (`preSignSize`) | `80.25 MiB` (`84,147,512 B`) | `82.75 MiB` (`86,774,328 B`) | Before `codesign --options runtime` |
| **Post-sign standalone probe binary (`size`)** | **`79.80 MiB` (`83,676,432 B`)** | **`83.42 MiB` (`87,470,544 B`)** | Minimum runtime binary (embedded `memvfs` `proj_db`) |
| **Signed Rust smoke binary (`duckdb = "=1.10505.0"`)** | **`74.15 MiB` (`77,755,472 B`)** | **`77.45 MiB` (`81,214,992 B`)** | Release Rust binary with embedded `memvfs` `proj_db` |
| **Optional bundle footprint (`probe` + `share/proj/`)** | **`87.84 MiB` (`92,110,026 B`)** | **`91.46 MiB` (`95,904,138 B`)** | Only if an external consumer opts into `share/proj/` |

Per-archive breakdown inside `<kit>/lib/` (Measured):

| Static Archive | `aarch64-apple-darwin` | `x86_64-apple-darwin` | Group |
| --- | --- | --- | --- |
| `libduckdb_static.a` | `57.30 MiB` (`60,081,456 B`) | `59.25 MiB` (`62,124,200 B`) | DuckDB core (256 members) |
| `libcore_functions_extension.a` | `10.47 MiB` (`10,977,504 B`) | `10.88 MiB` (`11,412,488 B`) | Core extension (23 members) |
| `libicu_extension.a` | `10.70 MiB` (`11,216,952 B`) | `10.73 MiB` (`11,248,936 B`) | Core extension (16 members) |
| `libparquet_extension.a` | `5.80 MiB` (`6,083,496 B`) | `6.09 MiB` (`6,382,216 B`) | Core extension (61 members) |
| `libjson_extension.a` | `2.63 MiB` (`2,756,360 B`) | `2.71 MiB` (`2,844,984 B`) | Core extension (29 members) |
| `libduckdb_generated_extension_loader.a` | `19.67 KiB` (`20,144 B`) | `20.01 KiB` (`20,488 B`) | Extension loader (1 member, 5 classes) |
| `libspatial_extension.a` | `11.83 MiB` (`12,405,840 B`) | `12.07 MiB` (`12,658,528 B`) | Spatial stack (37 members) |
| `libgdal.a` | `21.25 MiB` (`22,277,064 B`) | `21.42 MiB` (`22,465,552 B`) | Spatial stack (742 members; 41 drivers, no `XLSX`, no plugin autoload) |
| `libgeos.a` | `7.63 MiB` (`8,000,288 B`) | `8.40 MiB` (`8,803,888 B`) | Spatial stack (LGPL, 447 members) |
| `libproj.a` | `6.41 MiB` (`6,720,496 B`) | `6.58 MiB` (`6,895,168 B`) | Spatial stack (203 members) |
| `libsqlite3.a` | `1.64 MiB` (`1,718,424 B`) | `1.53 MiB` (`1,599,768 B`) | Spatial stack (1 member) |
| `libgeos_c.a` | `464.73 KiB` (`475,880 B`) | `501.01 KiB` (`513,032 B`) | Spatial stack (LGPL, 2 members) |
| `libexpat.a` | `198.25 KiB` (`203,008 B`) | `223.05 KiB` (`228,400 B`) | Spatial stack (3 members) |
| `libz.a` | `102.28 KiB` (`104,736 B`) | `114.90 KiB` (`117,656 B`) | Spatial stack (15 members) |

The eight spatial-stack archives (`libspatial_extension.a`, `libgdal.a`,
`libgeos.a`, `libproj.a`, `libsqlite3.a`, `libgeos_c.a`, `libexpat.a`,
`libz.a`) total `49.50 MiB` (`51,905,736 B`) on `arm64` and `50.81 MiB`
(`53,281,992 B`) on `x86_64` before linker dead-stripping and relocation.

### Comparison with Dynamic Extension Fallback

The rejected fallback architecture would ship a non-spatial DuckDB binary in a
confined helper process with `com.apple.security.cs.disable-library-validation`
enabled and download the official signed `spatial.duckdb_extension` on first
spatial use.

Host-measured stock DuckDB `1.5.5` fallback stand-in sizes:

- Non-spatial helper stand-in (`@duckdb/node-bindings-darwin-arm64@1.5.5-r.4`
  `libduckdb.dylib` slices measured via `lipo -detailed_info`): `57,236,352 B`
  (`54.59 MiB`) on `arm64`, `59,743,808 B` (`56.98 MiB`) on `x86_64`.
- Official `spatial.duckdb_extension` (`v1.5.5`, `osx_arm64`): `59,591,422 B`
  (`56.83 MiB`) uncompressed on disk, `20,203,053 B` (`20.20 MB`)
  gzip-compressed download.
- Combined installed `arm64` fallback stand-in footprint: `116,827,774 B`
  (`111.42 MiB`) once spatial is downloaded.

Compared against the `111.42 MiB` (`116,827,774 B`) installed `arm64`
dynamic-fallback stand-in, the static build is **`31.62 MiB` smaller** using
the post-sign C++ probe binary alone (`79.80 MiB`, with embedded `memvfs`
`proj_db`), **`37.26 MiB` smaller** using the signed Rust `duckdb = "=1.10505.0"`
smoke binary (`74.15 MiB`), and still **`23.57 MiB` smaller** even if a bundle
opts into shipping the optional external `8.04 MiB` `share/proj/` directory
(`87.84 MiB` total).

| Dimension | Static Native Kit (Chosen) | Dynamic Extension Fallback (Not Used) |
| --- | --- | --- |
| Hardened runtime & library validation | **[Measured]** Hardened runtime on, `validationDisabled: false`, zero non-system dylibs | **[Estimated]** Requires `com.apple.security.cs.disable-library-validation` on the confined helper to load an upstream-signed extension binary |
| External extension surface | **[Measured]** Disabled at compile time (`DISABLE_EXTENSION_LOAD=ON`); pre-lockdown `INSTALL`, `LOAD`, and path-based `LOAD` rejected | **[Estimated]** Runtime extension loader must stay enabled in the helper and enforce strict extension signature/allowlist checks |
| Offline first-run spatial queries | **[Measured]** Works with empty `HOME`, empty `PROJ_DATA`, and zero network using embedded `memvfs` `proj_db` | **[Measured]** Fails offline until first-run `20.20 MB` gzip (`56.83 MiB` uncompressed) extension download succeeds |
| Per-arch installed footprint (`arm64`) | **[Measured]** `79.80 MiB` post-sign C++ probe (`74.15 MiB` signed Rust smoke binary) with embedded `memvfs` `proj_db` (`31.62 MiB` to `37.26 MiB` smaller than fallback); optional `+ 8.04 MiB` (`87.84 MiB` total, still `23.57 MiB` smaller) if shipping external `share/proj/` | **[Measured stand-in]** `111.42 MiB` (`54.59 MiB` `libduckdb.dylib` non-spatial helper stand-in + `56.83 MiB` uncompressed `spatial.duckdb_extension`; `56.98 MiB` `x86_64` non-spatial slice) |
| Cold CI build time (cache miss) | **[Measured]** `659.0 s` to `839.7 s` (`arm64`), `560.7 s` to `1,034.4 s` (`x86_64`) across two contended clean cold builds on 16-core Apple Silicon | **[Estimated]** ~`60-120 s` for stock `duckdb` bundled build without spatial |
| Warm CI / local build time (cache hit) | **[Measured]** `2.55 s` (`arm64`), `2.91 s` (`x86_64`) minimal-PATH offline cache validation + `8.6 s` to `9.8 s` probe link | **[Estimated]** ~`1-3 s` incremental Cargo rebuild |
| LGPL-2.1-only GEOS compliance | **[Measured]** Separate `libgeos.a` + `libgeos_c.a`; GEOS relink + hardened sign + offline verify `17.61 s` (`arm64`) without rebuilding DuckDB, GDAL, or PROJ | **[Estimated]** Upstream extension bundles GEOS inside the signed `.duckdb_extension` binary |

## Apple Release Signing and Notarization Checks

Local verification validates hardened runtime and library validation using
ad-hoc signatures (`codesign --force --sign - --options runtime`). The
following release-gate checks cannot be executed without Apple Developer ID
credentials and must run in release packaging CI:

1. **Developer ID signing and secure timestamping:** Sign both the desktop
   query helper binary and the outer `.app` bundle with a `Developer ID Application`
   certificate, `--options runtime`, and `--timestamp`, keeping
   `com.apple.security.cs.disable-library-validation` absent from every
   entitlements plist.
2. **Signature and Team ID verification:** Run `codesign --verify --deep --strict --verbose=4 <Avandar.app>`
   and `codesign -dvv <helper-binary>`, confirming `flags=0x10000(runtime)` (no
   `adhoc` flag) and a valid Apple Team ID.
3. **Notarization and stapling:** Submit the packaged `.dmg` / `.app` archive
   via `xcrun notarytool submit ... --wait`, staple the ticket with
   `xcrun stapler staple`, and validate with `xcrun stapler validate`.
4. **Gatekeeper and clean-host verification:** Confirm
   `spctl -a -vv --type execute <Avandar.app>` reports acceptance, then launch
   and execute offline spatial queries on clean macOS `15+` Apple Silicon and
   Intel (or Rosetta) hosts with network disabled.

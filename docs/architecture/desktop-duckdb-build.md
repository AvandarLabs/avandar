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
SQLite, Expat, and zlib) from pinned, SHA-256-verified source archives into
single-architecture static archives. External extension loading is disabled at
compile time (`EXTENSION_STATIC_BUILD=ON`, `DISABLE_EXTENSION_LOAD=ON`) and
network-backed spatial drivers are compiled out (`SPATIAL_USE_NETWORK=OFF`).

Static linking passed full offline verification on macOS `15.0+` for both
`aarch64-apple-darwin` (native Apple Silicon) and `x86_64-apple-darwin`
(verified under Rosetta) with:

- Hardened Runtime enabled (`flags=0x10002(adhoc,runtime)` under local ad-hoc
  signing) and library validation intact (`validationDisabled: false`, no
  `com.apple.security.cs.disable-library-validation` entitlement).
- Zero non-system dynamic libraries (`otool -L` lists only `/usr/lib/libiconv.2.dylib`,
  `CoreFoundation`, `SystemConfiguration`, `/usr/lib/libc++.1.dylib`, and
  `/usr/lib/libSystem.B.dylib`).
- Bundled offline coordinate transformation database (`share/proj/proj.db`)
  with `PROJ_NETWORK=OFF`, verified inside a macOS Seatbelt profile
  (`apps/desktop/native/duckdb/offline.sb`) that denies all network access and
  blocks host `~/.duckdb` and Homebrew/local PROJ directories.
- Separate GEOS static archives (`libgeos_c.a` and `libgeos.a`) preserved for
  LGPL-2.1-only relinking without rebuilding DuckDB, GDAL, or PROJ.

Because full static linking succeeded cleanly on both macOS architectures with
hardened runtime and library validation intact, Avandar Desktop does not rely
on dynamic spatial extension loading or a library-validation entitlement
exception.

## Source Provenance, Cache Layout, and Build Commands

All upstream source URLs, pinned commits/tags, SHA-256/SHA-512 digests, and
licenses live in `apps/desktop/native/duckdb/inputs.json` and are summarized
with full notices in `apps/desktop/native/duckdb/NOTICE.md`. The exact
statically linked extension list (`core_functions`, `icu`, `json`, `parquet`,
`spatial`) and disallowed optional extensions (`SKIP_EXTENSIONS`) are pinned in
`apps/desktop/native/duckdb/extensions.cmake`.

### Pinned Dependency Stack

| Component | Version | Ref / Commit | License | Role in Kit |
| --- | --- | --- | --- | --- |
| `duckdb` | `1.5.5` | `d8cdaa33fda8df955cc76ef58a280f68f4cd43fa` | MIT | Core engine + `core_functions`, `icu`, `json`, `parquet` |
| `duckdb-spatial` | `eb1e57c9d92c` | `eb1e57c9d92c0f3f76eb03eaa52c315090f328cc` | MIT | Spatial SQL functions, geometry types, OGR/PROJ/GEOS bindings |
| `geos` | `3.14.1` | `7db6f62d50221a7ccac91c329a9a4fe61d172a56` | LGPL-2.1-only | Geometry predicates and operations (`ST_Intersects`, `ST_Buffer`) |
| `gdal` | `3.8.5` | `v3.8.5` | MIT | Offline OGR vector format drivers (42 offline drivers; network drivers off) |
| `proj` | `9.1.1` | `9.1.1` | MIT | Coordinate transformations (`ST_Transform`) and `share/proj/proj.db` |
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
          libduckdb.a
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
```

`inputDigest` is a SHA-256 hash over canonicalized JSON containing the schema
version, DuckDB version, target triple, macOS deployment target (`15.0`),
compiler version, macOS SDK version, sorted extensions list, build options,
`extensions.cmake` SHA-256, and sorted pinned source digests. Every build
stages into a hidden `.staging-*` directory, computes `artifactDigest` across
all staged files, runs `validateKit` (verifying schema, extension allowlist,
exact 14-archive inventory, path containment, `lipo -archs` single-target
architecture, `_duckdb_open` and extension loader symbols, and separate GEOS
archive placement where `_GEOSversion` exists only in `libgeos_c.a` and never
in `libduckdb.a`, `libspatial_extension.a`, or `libgdal.a`), and publishes
atomically via `rename`.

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
PATH=/usr/bin:/bin node apps/desktop/native/duckdb/build.mjs \
  --target aarch64-apple-darwin --offline
PATH=/usr/bin:/bin node apps/desktop/native/duckdb/build.mjs \
  --target x86_64-apple-darwin --offline

# 3. Compile, hardened-sign, and verify standalone C++ probe offline against
#    apps/desktop/native/duckdb/reference-1.5.5.json
node apps/desktop/native/duckdb/verify.mjs --target aarch64-apple-darwin
node apps/desktop/native/duckdb/verify.mjs --target x86_64-apple-darwin

# 4. Run behavioral test suites
node --test apps/desktop/native/duckdb/build.test.mjs
node --test apps/desktop/native/duckdb/probe.test.mjs
node --test apps/desktop/native/duckdb/relink.test.mjs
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

### Environment Variables and Cargo Directives

Configure `libduckdb-sys` to link the prebuilt static archive instead of
compiling a bundled DuckDB copy:

```sh
export DUCKDB_STATIC=1
export DUCKDB_LIB_DIR="<kit>/lib"
export DUCKDB_INCLUDE_DIR="<kit>/include"
```

In the query helper crate's `build.rs`, emit linker search paths and libraries
directly from `kit.json` (`kit.library` followed by `kit.linkFlags` in exact
dependency order):

```rust
// Link search directory from kit.library's parent (<kit>/lib).
println!("cargo:rustc-link-search=native={}", kit_lib_dir.display());

// Core DuckDB archive (kit.library -> libduckdb.a).
println!("cargo:rustc-link-lib=static=duckdb");

// Transitive static archives from kit.linkFlags in exact order.
for archive in [
    "duckdb_generated_extension_loader",
    "core_functions_extension",
    "parquet_extension",
    "json_extension",
    "icu_extension",
    "spatial_extension",
    "gdal",
    "proj",
    "geos_c",
    "geos",
    "expat",
    "sqlite3",
    "z",
] {
    println!("cargo:rustc-link-lib=static={archive}");
}

// macOS system libraries and frameworks from kit.linkFlags.
println!("cargo:rustc-link-lib=dylib=iconv");
println!("cargo:rustc-link-lib=framework=CoreFoundation");
println!("cargo:rustc-link-lib=framework=SystemConfiguration");
println!("cargo:rustc-link-lib=dylib=c++");
```

If a crate build uses `DUCKDB_STATIC=1` with `libduckdb-sys` already emitting
`cargo:rustc-link-lib=static=duckdb`, omit the duplicate `static=duckdb` line
in `build.rs` and emit only the transitive extension, geospatial, and system
libraries from `kit.linkFlags`. Always keep `geos_c` immediately before `geos`
and `spatial_extension` before `gdal`, `proj`, `geos_c`, `geos`, `expat`,
`sqlite3`, and `z`.

### Runtime Environment and Session Lockdown

Package `<kit>/share/proj` (`kit.projData`, containing `proj.db` and support
tables) into the desktop application's read-only resource directory. Before
opening a DuckDB database in the query helper process:

1. Set `PROJ_DATA` to the bundled `proj` resource directory and set
   `PROJ_NETWORK=OFF` so PROJ never attempts network grid fetches or reads host
   directories.
2. Unset `DUCKDB_EXTENSION_DIRECTORY`, `DUCKDB_HOME`, `PROJ_LIB`, and
   `GDAL_DATA` so host environments cannot divert runtime resolution.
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

GEOS (`3.14.1`) is licensed under `LGPL-2.1-only`. Every kit preserves
`libgeos_c.a` and `libgeos.a` as standalone archives, and `validateKit` rejects
any kit where `_GEOSversion` appears in `libduckdb.a`, `libspatial_extension.a`,
or `libgdal.a`. Any user or integrator can compile a modified or updated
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
matching the target kit:

```sh
OSX_ARCH="arm64" # or "x86_64"
SDK_PATH="$(xcrun --show-sdk-path)"
CC_PATH="$(xcrun --find clang)"
CXX_PATH="$(xcrun --find clang++)"
NINJA_PATH="$(which ninja)"

MACOSX_DEPLOYMENT_TARGET=15.0 cmake \
  -S "$GEOS_SRC" \
  -B /tmp/geos-relink/build \
  -G Ninja \
  -DCMAKE_MAKE_PROGRAM="$NINJA_PATH" \
  -DCMAKE_C_COMPILER="$CC_PATH" \
  -DCMAKE_CXX_COMPILER="$CXX_PATH" \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
  -DCMAKE_OSX_ARCHITECTURES="$OSX_ARCH" \
  -DCMAKE_OSX_DEPLOYMENT_TARGET=15.0 \
  -DCMAKE_OSX_SYSROOT="$SDK_PATH" \
  -DCMAKE_INSTALL_PREFIX=/tmp/geos-relink/install \
  -DCMAKE_IGNORE_PREFIX_PATH="/opt/homebrew;/usr/local" \
  -DCMAKE_FIND_USE_SYSTEM_ENVIRONMENT_PATH=OFF \
  -DCMAKE_FIND_FRAMEWORK=LAST \
  -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
  -DBUILD_SHARED_LIBS=OFF \
  -DBUILD_ASTYLE=OFF \
  -DBUILD_DOCUMENTATION=OFF \
  -DBUILD_GEOSOP=OFF \
  -DBUILD_TESTING=OFF \
  -DBUILD_BENCHMARKS=OFF

cmake --build /tmp/geos-relink/build --parallel
cmake --install /tmp/geos-relink/build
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

`relink.mjs` performs five checks automatically before returning:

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
5. Executes the rebuilt binary offline inside `offline.sb` via `verifyKit` and
   verifies all spatial queries, extension lockdown denials, and exact
   `kit.extensions` preservation.

### Step 4: Relink the Rust Desktop Query Helper

To relink the Rust query helper binary with a replacement GEOS build without
rebuilding DuckDB, GDAL, or PROJ:

1. Stage a directory containing symlinks (or copies) to the original kit's
   non-GEOS static archives (`libduckdb.a`, extension archives, `libgdal.a`,
   `libproj.a`, `libexpat.a`, `libsqlite3.a`, `libz.a`) plus the replacement
   `libgeos_c.a` and `libgeos.a`.
2. Point `DUCKDB_LIB_DIR` (and the query helper's kit override directory) at
   that staged directory and run `cargo build --release` for the query helper
   binary.
3. Re-sign the rebuilt helper binary with hardened runtime
   (`codesign --force --sign - --options runtime <helper-binary>`) for local
   execution, or with your own Apple Developer ID certificate for distribution.

## Component-and-Version Reproducibility

Two clean builds from the same pinned source archives are verified by comparing
their declared component inventory and versions rather than signed Mach-O file
bytes or `artifactDigest`. Signed Mach-O binaries contain code-signature
metadata that differs across signing runs, and static archives can embed
archive member timestamps or toolchain metadata across clean build directories.

`compareCleanBuilds(kitA, kitB)` in `apps/desktop/native/duckdb/relink.mjs`
compares:

- `version` (DuckDB version `1.5.5`)
- `target` (`aarch64-apple-darwin` or `x86_64-apple-darwin`)
- `sdk.deploymentTarget` (`15.0`)
- Sorted `extensions` (`core_functions`, `icu`, `json`, `parquet`, `spatial`)
- Sorted 14 `staticArchives` basenames
- Sorted 8 component `(name, version, license)` records from `kit.licenses`

To prove repeatability across two clean builds from the same verified source
archives:

```sh
# Copy verified sources into two clean cache directories and run offline builds
node apps/desktop/native/duckdb/build.mjs \
  --target aarch64-apple-darwin --cache-dir /tmp/clean-cache-a --offline
node apps/desktop/native/duckdb/build.mjs \
  --target aarch64-apple-darwin --cache-dir /tmp/clean-cache-b --offline

# Compare the two resulting manifests by component inventory and versions
node apps/desktop/native/duckdb/relink.mjs \
  --compare /tmp/clean-cache-a/aarch64-apple-darwin/1.5.5/<digest>/kit.json \
            /tmp/clean-cache-b/aarch64-apple-darwin/1.5.5/<digest>/kit.json
```

The command exits `0` and prints `"matches": true` when both clean builds
declare the exact same component inventory, extensions, archives, and versions.

## Install-Independent Windows x64 MSVC Recipe

Target triple: `x86_64-pc-windows-msvc` (`DUCKDB_EXPLICIT_PLATFORM=windows_amd64`).

> **Verification scope:** This Windows recipe is structurally verified locally
> against the pinned source tarballs, `apps/desktop/native/duckdb/extensions.cmake`,
> `duckdb-spatial/CMakeLists.txt`, and every patch in
> `duckdb-spatial/vcpkg_ports/`. Native execution and binary verification are
> deferred to Windows CI runners.

### Prerequisites (No vcpkg or Network Access During Build)

Run inside a **Visual Studio 2022 x64 Native Tools Command Prompt**
(`vcvars64.bat` initialized):

- Visual Studio 2022 Build Tools (MSVC `cl.exe`, `lib.exe`, `link.exe`,
  `dumpbin.exe`, Windows 10/11 SDK)
- CMake `>= 3.24` and Ninja
- Python 3
- `sqlite3.exe` (host CLI used by PROJ during build to generate `proj.db`)
- `patch.exe` and `tar.exe` (Git for Windows `usr/bin` plus Windows `bsdtar`)
- The 8 verified source tarballs from `apps/desktop/native/duckdb/inputs.json`
  pre-downloaded into `<cache>\sources\` and verified against their SHA-256 and
  SHA-512 digests before building offline

### Common CMake Flags

All 8 components share the dynamic MSVC CRT (`/MD`, `MultiThreadedDLL`) to
match Rust's default `x86_64-pc-windows-msvc` target and `duckdb-spatial`'s
`MD.lib` Expat discovery rule, while linking all third-party libraries
statically (`-DBUILD_SHARED_LIBS=OFF`):

```powershell
$Deps = "C:\duckdb-build\deps"
$CommonArgs = @(
  "-G", "Ninja",
  "-DCMAKE_C_COMPILER=cl",
  "-DCMAKE_CXX_COMPILER=cl",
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
4. **geos `3.14.1` (LGPL-2.1-only, kept separate):**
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
   `-DBUILD_TESTING=OFF`, `-DEXE_SQLITE3=<path-to-sqlite3.exe>`, build, and
   install. Produces `$Deps\lib\proj.lib` and `$Deps\share\proj\proj.db`.
6. **gdal `3.8.5`:**
   Apply six patches from `$SpatialPorts\gdal\`:
   `find-link-libraries.patch`, `fix-gdal-target-interfaces.patch`,
   `target-is-valid.patch`, `duckdb_gdal_json.patch`,
   `duckdb_gdal_remove_filehandler.patch`, and
   `duckdb_gdal_windows_static.patch` (sets static library `/machine:x64` for
   `AMD64`). Replace `__has_include("absl/strings/string_view.h")` with `(0)`
   in `ogr/ogrsf_frmts/flatgeobuf/flatbuffers/base.h`. Configure with
   `$CommonArgs`, `-DBUILD_DOCS=OFF`, `-DBUILD_TESTING=OFF`, `-DBUILD_APPS=OFF`,
   `-DBUILD_PYTHON_BINDINGS=OFF`, `-DGDAL_USE_EXTERNAL_LIBS=OFF`,
   `-DGDAL_USE_INTERNAL_LIBS=ON`, `-DGDAL_USE_ZLIB=ON`,
   `-DGDAL_USE_ZLIB_INTERNAL=OFF`, `-DGDAL_USE_PNG=OFF`,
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
   the 42 offline `OGR_ENABLE_DRIVER_*=ON` flags matching `build.mjs`, the 7
   network `OGR_ENABLE_DRIVER_*=OFF` flags, and explicit `ZLIB_*`, `EXPAT_*`,
   and `SQLite3_*` paths inside `$Deps`. Produces `$Deps\lib\gdal.lib`.
7. **duckdb `1.5.5` + `duckdb-spatial`:**
   Apply DuckDB's release patch
   `<duckdb-src>\.github\patches\extensions\spatial\0001-reset-storage.patch` to
   `duckdb-spatial`. Configure DuckDB with `$CommonArgs`,
   `-DPython3_EXECUTABLE=<path-to-python.exe>`,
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
- `lib/`: `duckdb.lib` (copied from `duckdb_static.lib`),
  `duckdb_generated_extension_loader.lib`, `core_functions_extension.lib`,
  `parquet_extension.lib`, `json_extension.lib`, `icu_extension.lib`,
  `spatial_extension.lib`, `gdal.lib`, `proj.lib`, `geos_c.lib`, `geos.lib`,
  `libexpatMD.lib`, `sqlite3.lib`, `zlibstatic.lib`
- `share/proj/`: `proj.db` and support tables
- `licenses/`: all 8 verbatim upstream license files
- `kit.json`: `target: "x86_64-pc-windows-msvc"`, `library: "<kit>\\lib\\duckdb.lib"`,
  and `linkFlags` listing the 13 transitive `.lib` files followed by Windows
  system libraries (`wbemuuid.lib`, `ws2_32.lib`, `rstrtmgr.lib`, `ole32.lib`,
  `shell32.lib`, `advapi32.lib`, `bcrypt.lib`, `crypt32.lib`)

### Windows Probe Compilation and Offline Verification

Static Windows C and C++ consumers linking `duckdb.lib` must define
`DUCKDB_STATIC_BUILD` (`/DDUCKDB_STATIC_BUILD`) so DuckDB headers do not emit
`__declspec(dllimport)` declarations.

```powershell
cl.exe /nologo /std:c++17 /O2 /EHsc /MD /DDUCKDB_STATIC_BUILD `
  /I"$Kit\include" `
  apps\desktop\native\duckdb\probe.cpp `
  "$Kit\lib\duckdb.lib" `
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

# Run with clean profile, offline PROJ data, and compare JSON stdout against
# apps/desktop/native/duckdb/reference-1.5.5.json
$env:USERPROFILE = "C:\duckdb-build\empty-home"
$env:PROJ_DATA = "$Kit\share\proj"
$env:PROJ_NETWORK = "OFF"
C:\duckdb-build\probe.exe `
  --sql apps\desktop\native\duckdb\probe.sql `
  --parquet C:\duckdb-build\fixture.parquet
```

## Measured Size and Build-Time Analysis

All static-kit numbers below were **measured** on a 16-core Apple Silicon macOS
host (`Apple clang version 21.0.0`, macOS SDK `26.4`, deployment target `15.0`).
Dynamic-extension fallback figures are explicitly labeled **Estimated**.

### Build and Verification Timings (Measured)

| Metric | `aarch64-apple-darwin` (Native) | `x86_64-apple-darwin` (Rosetta) | Status |
| --- | --- | --- | --- |
| Cold full kit build (all 8 components) | `186 s` | `264 s` | Measured |
| Warm cache hit validation (`PATH=/usr/bin:/bin`, offline) | `677 ms` | `590 ms` | Measured |
| GEOS-only rebuild from pinned source (`buildGeosFromSource`) | `~31 s` | N/A (not timed separately) | Measured (arm64) |
| Probe compile + link (`compileProbe`) | `2,950.78 ms` | `4,068.32 ms` | Measured |
| Hardened runtime ad-hoc sign + inspect (`signAndInspectProbe`) | `181.74 ms` | `386.87 ms` | Measured |
| Sandboxed offline probe wall execution (`sandbox-exec`) | `719.96 ms` | `13,155.26 ms` (Rosetta) | Measured |
| Probe internal SQL workload total (Parquet + JSON + ICU + PROJ + GEOS + denials) | `54.40 ms` | `70.60 ms` | Measured |
| Full `verifyKit` end-to-end duration | `4,039.29 ms` | `17,794.11 ms` | Measured |
| GEOS relink + hardened sign + offline `verifyKit` (`relink`) | `5,764.48 ms` | N/A (same link flow) | Measured (arm64) |
| Max numeric difference vs. stock DuckDB `1.5.5` | `0` | `1.37e-9` (tolerance `1e-3`) | Measured |

### Kit, Archive, Map/Projection Data, and Binary Sizes (Measured)

Shared verified source archive cache (`.temp/desktop-duckdb/sources/`):
`178,168,964` bytes (`169.92 MiB`; `170 MiB` APFS disk usage).

| Artifact | `aarch64-apple-darwin` | `x86_64-apple-darwin` | Notes |
| --- | --- | --- | --- |
| Total cached kit directory (apparent / APFS `du -sh`) | `150.10 MiB` / `154 MiB` | `154.18 MiB` / `158 MiB` | Build cache only, not shipped verbatim |
| `lib/` (14 static archives combined) | `136.58 MiB` (`143,211,888 B`) | `140.65 MiB` (`147,481,168 B`) | Link inputs |
| `include/` (DuckDB headers) | `5.43 MiB` (`5,689,624 B`) | `5.43 MiB` (`5,689,624 B`) | Compile-time only |
| `share/proj/` (complete offline PROJ data dir) | `8.04 MiB` (`8,433,594 B`) | `8.04 MiB` (`8,433,594 B`) | Shipped in app resources |
| `share/proj/proj.db` (CRS SQLite database) | `7.92 MiB` (`8,302,592 B`) | `7.92 MiB` (`8,302,592 B`) | Required for offline `ST_Transform` |
| `licenses/` (8 verbatim upstream notices) | `53.24 KiB` (`54,514 B`) | `53.24 KiB` (`54,514 B`) | Shipped with app notices |
| **Signed standalone probe binary (`probe`)** | **`80.32 MiB` (`84,221,384 B`)** | **`82.84 MiB` (`86,864,024 B`)** | Fully linked + hardened signed |
| **Shipped per-arch runtime footprint (`probe` + `share/proj/`)** | **`88.36 MiB`** | **`90.88 MiB`** | Uncompressed; `.dmg` compresses further |

Per-archive breakdown inside `<kit>/lib/` (Measured):

| Static Archive | `aarch64-apple-darwin` | `x86_64-apple-darwin` | Group |
| --- | --- | --- | --- |
| `libduckdb.a` | `57.30 MiB` (`60,081,640 B`) | `59.25 MiB` (`62,124,376 B`) | DuckDB core |
| `libcore_functions_extension.a` | `10.47 MiB` (`10,977,504 B`) | `10.88 MiB` (`11,412,488 B`) | Core extension |
| `libicu_extension.a` | `10.70 MiB` (`11,216,952 B`) | `10.73 MiB` (`11,248,936 B`) | Core extension |
| `libparquet_extension.a` | `5.80 MiB` (`6,083,496 B`) | `6.09 MiB` (`6,382,216 B`) | Core extension |
| `libjson_extension.a` | `2.63 MiB` (`2,756,360 B`) | `2.71 MiB` (`2,844,984 B`) | Core extension |
| `libduckdb_generated_extension_loader.a` | `19.67 KiB` (`20,144 B`) | `20.01 KiB` (`20,488 B`) | Extension loader |
| `libspatial_extension.a` | `11.83 MiB` (`12,405,840 B`) | `12.07 MiB` (`12,658,528 B`) | Spatial stack |
| `libgdal.a` | `21.41 MiB` (`22,446,664 B`) | `21.58 MiB` (`22,631,000 B`) | Spatial stack |
| `libgeos.a` | `7.63 MiB` (`8,000,288 B`) | `8.40 MiB` (`8,803,888 B`) | Spatial stack (LGPL) |
| `libproj.a` | `6.41 MiB` (`6,720,952 B`) | `6.58 MiB` (`6,895,408 B`) | Spatial stack |
| `libsqlite3.a` | `1.64 MiB` (`1,718,424 B`) | `1.53 MiB` (`1,599,768 B`) | Spatial stack |
| `libgeos_c.a` | `464.73 KiB` (`475,880 B`) | `501.01 KiB` (`513,032 B`) | Spatial stack (LGPL) |
| `libexpat.a` | `198.25 KiB` (`203,008 B`) | `223.05 KiB` (`228,400 B`) | Spatial stack |
| `libz.a` | `102.28 KiB` (`104,736 B`) | `114.90 KiB` (`117,656 B`) | Spatial stack |

The eight spatial-stack archives (`libspatial_extension.a`, `libgdal.a`,
`libgeos.a`, `libproj.a`, `libsqlite3.a`, `libgeos_c.a`, `libexpat.a`,
`libz.a`) total `49.66 MiB` (`52,075,792 B`) on `arm64` and `50.97 MiB`
(`53,447,680 B`) on `x86_64` before linker dead-stripping and relocation.

### Comparison with Dynamic Extension Fallback

The rejected fallback architecture would ship a non-spatial DuckDB binary in a
confined helper process with `com.apple.security.cs.disable-library-validation`
enabled and download the official signed `spatial.duckdb_extension` (~20 MB
compressed) on first spatial use.

| Dimension | Static Native Kit (Chosen) | Dynamic Extension Fallback (Not Used) |
| --- | --- | --- |
| Hardened runtime & library validation | **[Measured]** Hardened runtime on, `validationDisabled: false`, zero non-system dylibs | **[Estimated]** Requires `com.apple.security.cs.disable-library-validation` on the confined helper to load an upstream-signed extension binary |
| External extension surface | **[Measured]** Disabled at compile time (`DISABLE_EXTENSION_LOAD=ON`); `INSTALL`/`LOAD` of unselected extensions rejected | **[Estimated]** Runtime extension loader must stay enabled in the helper and enforce strict extension signature/allowlist checks |
| Offline first-run spatial queries | **[Measured]** Works with empty `HOME`, zero network, and bundled `8.04 MiB` `share/proj/` | **[Estimated]** Fails offline until first-run ~20 MB extension download succeeds |
| Per-arch helper + PROJ footprint | **[Measured]** `88.36 MiB` (`arm64`), `90.88 MiB` (`x86_64`) uncompressed (`80.32`/`82.84 MiB` binary + `8.04 MiB` `share/proj/`) | **[Estimated]** ~`50-55 MiB` non-spatial helper binary in bundle + ~`20 MB` compressed (~`45-55 MiB` uncompressed) downloaded `spatial.duckdb_extension` cached on user disk; comparable total disk usage once installed |
| Cold CI build time (cache miss) | **[Measured]** `186 s` (`arm64`), `264 s` (`x86_64`) on 16-core Apple Silicon | **[Estimated]** ~`60-120 s` for stock `duckdb` bundled build without spatial |
| Warm CI / local build time (cache hit) | **[Measured]** `677 ms` (`arm64`), `590 ms` (`x86_64`) cache validation + `3-4 s` link | **[Estimated]** ~`1-3 s` incremental Cargo rebuild |
| LGPL-2.1-only GEOS compliance | **[Measured]** Separate `libgeos.a` + `libgeos_c.a`; GEOS-only rebuild `~31 s`, relink + verify `5.76 s` | **[Estimated]** Upstream extension bundles GEOS inside the signed `.duckdb_extension` binary |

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

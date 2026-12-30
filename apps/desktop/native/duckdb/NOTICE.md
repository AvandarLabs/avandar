# Third-Party Native Library Notices (Avandar Desktop DuckDB Kit)

This file lists the third-party native libraries, pinned source references,
cryptographic digests, licenses, vendored dependency attributions, and LGPL
relinking notices for the static DuckDB and spatial native kit built by
`apps/desktop/native/duckdb/build.mjs` and pinned in
`apps/desktop/native/duckdb/inputs.json`.

Every built kit stages the verbatim upstream license file for each top-level
component into `<kit>/licenses/<component>.txt` and for each linked vendored
or embedded third-party component into
`<kit>/licenses/vendored/<source>/<id>.txt` (62 total notice files: 8
top-level and 54 vendored), recording every path in `<kit>/kit.json`. Release
packaging must ship this notice file alongside all verbatim notice files
listed in `kit.licenses`.

Scope criterion: staged notices cover all 8 pinned top-level components, every
compiled vendored third-party library whose object code is present in the 14
static archives and not already carried verbatim by its parent license file,
and every compiled embedded third-party code block with distinct binary or
documentation notice obligations, license terms, non-endorsement disclaimers,
or separate upstream project origin. Individual file-level contributor credits
under a parent component's own uniform license terms, source-only notices
without binary redistribution requirements, Bison parser exceptions,
public-domain files (noted below), and uncompiled optional codecs or drivers
are covered by the parent component's notice or excluded from separate staged
files.

This software is based in part on the work of the Independent JPEG Group
(bundled 12-bit JPEG support in GDAL `libgdal.a`).
This product includes software developed by the University of California, Berkeley.

## Component Inventory and Source Provenance

| Component | Version | Pinned Ref / Commit | License | Upstream Archive URL |
| --- | --- | --- | --- | --- |
| `duckdb` (includes `core_functions`, `icu`, `json`, `parquet`) | `1.5.5` | `d8cdaa33fda8df955cc76ef58a280f68f4cd43fa` | MIT | `https://github.com/duckdb/duckdb/archive/d8cdaa33fda8df955cc76ef58a280f68f4cd43fa.tar.gz` |
| `duckdb-spatial` (includes bundled `yyjson`, `protozero`, `shapelib`) | `eb1e57c9d92c` | `eb1e57c9d92c0f3f76eb03eaa52c315090f328cc` | MIT | `https://github.com/duckdb/duckdb-spatial/archive/eb1e57c9d92c0f3f76eb03eaa52c315090f328cc.tar.gz` |
| `geos` | `3.14.2dev` (port `3.14.1`, CAPI `3.14.2dev-CAPI-1.20.5`) | `7db6f62d50221a7ccac91c329a9a4fe61d172a56` | LGPL-2.1-only | `https://github.com/libgeos/geos/archive/7db6f62d50221a7ccac91c329a9a4fe61d172a56.tar.gz` |
| `gdal` | `3.8.5` | `v3.8.5` | MIT | `https://github.com/OSGeo/gdal/releases/download/v3.8.5/gdal-3.8.5.tar.gz` |
| `proj` | `9.1.1` | `9.1.1` | MIT | `https://github.com/OSGeo/PROJ/releases/download/9.1.1/proj-9.1.1.tar.gz` |
| `sqlite3` | `3.49.1` | `3490100` | Public Domain (`blessing`) | `https://sqlite.org/2025/sqlite-autoconf-3490100.tar.gz` |
| `expat` | `2.7.3` | `R_2_7_3` | MIT | `https://github.com/libexpat/libexpat/releases/download/R_2_7_3/expat-2.7.3.tar.gz` |
| `zlib` | `1.3.1` | `v1.3.1` | Zlib | `https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.gz` |

### Verified Source Archive Digests

| Component | Filename | SHA-256 | SHA-512 |
| --- | --- | --- | --- |
| `duckdb` | `duckdb-1.5.5.tar.gz` | `8eb72543d047018df3f5cd82f2fee5846d0682823b4860d699cdbf3f8459035a` | `48e994b37fd96e7495451c909b92846a6f901ca7ff5f7c6ff0aec5b4c1967af5c9ca937f1a11e0eb2e0d746d593e159eea3a1b44e71ed6204dbab673efb69a63` |
| `duckdb-spatial` | `duckdb-spatial-eb1e57c9d92c.tar.gz` | `e51345a68da44cf79a136f00859b321484e7db5425a940f7ba7d876941031e8d` | `633f311a93fe6be26f20a6e566c2c9723aaf9016ee5e226c1cb88bae1a5e71aaaf292867a519fd8f1284bcb9acb4b179b98f2134ee320ab93a595a71b6adb85d` |
| `geos` | `geos-3.14.1.tar.gz` | `6fa7784fa295e9577ecf29299c9084803e971d1fb259d475e26fc2cec72b2d9c` | `989edcfd65b49f9c1e063b39ceb0bec0196dce4f3fbfebb935005a9137c918b37dd3a6e866129c2ac1bac8eacf8e1f67a9569693b98711e1d25f2096d4512518` |
| `gdal` | `gdal-3.8.5.tar.gz` | `0c865c7931c7e9bb4832f50fb53aec8676cbbaccd6e55945011b737fb89a49c2` | `7e5c77746cf143bb6545bc812588ad726d73dbfe15c3ac3a8b5046af9d697294fa34a818e3161dcee325aa48d807201b3bbf1f222fb874fdaa4b0bd9ea7dadd7` |
| `proj` | `proj-9.1.1.tar.gz` | `003cd4010e52bb5eb8f7de1c143753aa830c8902b6ed01209f294846e40e6d39` | `b9d19a999e063e465579eb86da3fd2aa32fd894f0d15ba178733bcbad92246b3b3ea1811a276cd556874e171a5ba7cfd678ce563c0b8626c6db9349a64c04726` |
| `sqlite3` | `sqlite-autoconf-3490100.tar.gz` | `106642d8ccb36c5f7323b64e4152e9b719f7c0215acf5bfeac3d5e7f97b59254` | `ace92f20fb13a28a8be0eb3560ebf79e71e882611108179b45abba6e77ec0964d75a96c1e187c0e5f883b83896fd44074ef244e1f589288b6354bc9db85223ca` |
| `expat` | `expat-2.7.3.tar.gz` | `821ac9710d2c073eaf13e1b1895a9c9aa66c1157a99635c639fbff65cdbdd732` | `274546c0755a7ad5db43a3b723274ba213482d68677ba3ff0f5ea1de63cdd66032214f6e8e167cc8482f7d056a31f3871c26329545d6565fee8661647e9877ce` |
| `zlib` | `zlib-1.3.1.tar.gz` | `9a93b2b7dfdac77ceba5a558a580e74667dd6fede4585b91eefb60f03b72df23` | `580677aad97093829090d4b605ac81c50327e74a6c2de0b85dd2e8525553f3ddde17556ea46f8f007f89e435493c9a20bc997d1ef1c1c2c23274528e3c46b94f` |

## LGPL-2.1-only Notice and Relinking Provision (GEOS)

The Geometry Engine - Open Source (GEOS) library is licensed under the GNU
Lesser General Public License, Version 2.1 only (`LGPL-2.1-only`).

To comply with Section 6 of LGPL-2.1 when statically linking GEOS into the
Avandar desktop query helper and standalone verification probe:

1. **Separate relinkable archives:** `libgeos.a` and `libgeos_c.a` (or
   `geos.lib` and `geos_c.lib` on Windows) are always preserved as standalone
   static archives in `<kit>/lib/`. GEOS symbols are never merged into
   `libduckdb_static.a` (or `duckdb_static.lib`), `libspatial_extension.a`, or
   `libgdal.a`.
2. **Corresponding source code:** The exact GEOS source commit used for this
   build is `libgeos/geos` commit `7db6f62d50221a7ccac91c329a9a4fe61d172a56`
   (version `3.14.2dev`, CAPI `3.14.2dev-CAPI-1.20.5`, packaged under spatial
   port label `3.14.1` in `geos-3.14.1.tar.gz`, SHA-256
   `6fa7784fa295e9577ecf29299c9084803e971d1fb259d475e26fc2cec72b2d9c`). No
   proprietary modifications are applied to GEOS.
3. **Relinking instructions and tooling:** Complete step-by-step instructions
   for rebuilding a modified version of GEOS from source and relinking the
   probe or desktop query helper without rebuilding DuckDB, GDAL, or PROJ are
   published in `docs/architecture/desktop-duckdb-build.md` and automated by
   `apps/desktop/native/duckdb/relink.mjs`.
4. **Verbatim license text:** The full verbatim text of the GNU Lesser General
   Public License Version 2.1 (February 1999) is included in upstream
   `COPYING`, staged into every built kit at `<kit>/licenses/geos.txt`, and
   available at `https://www.gnu.org/licenses/old-licenses/lgpl-2.1.txt`.
5. **No warranty:** GEOS is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Lesser
   General Public License Version 2.1 for more details.

## Vendored Third-Party Component Notices

Every linked vendored third-party library and qualifying embedded third-party
code block compiled into `duckdb`, `duckdb-spatial`, `geos`, `proj`, and
`gdal` under the scope criterion above is staged verbatim under
`<kit>/licenses/vendored/<source>/` and listed in `<kit>/kit.json`
(`kit.licenses`) with its explicit upstream version or
`vendored@<source>/<ref>` snapshot identifier. Dual-licensed components carry
explicit license selections below:

- **Mbed TLS (`duckdb/mbedtls`):** Dual-licensed under
  `Apache-2.0 OR GPL-2.0-or-later`; Avandar selects **Apache-2.0**.
- **Ryu (`geos/ryu`, `geos/ryu-apache2`):** Dual-licensed under
  `Apache-2.0 OR Boost-1.0`; Avandar selects **Apache-2.0**.
- **Shapelib (`duckdb-spatial/shapelib`, `gdal/shapelib`):** Dual-licensed
  under `MIT OR LGPL-2.0-or-later`; Avandar selects **MIT**.

Public-domain source files compiled into the kit carry no redistribution
restriction and are noted here for completeness: `gdal/port/cpl_md5.cpp`
(Colin Plumb), `gdal/port/cpl_sha1.cpp` (Brad Conte public-domain core, Even
Rouault MIT wrapper), `gdal/port/cpl_time.cpp` (public domain),
`proj/src/projections/isea.cpp` (Nathan Wagner), and
`duckdb-spatial/src/spatial/util/memvfs.c` (SQLite public-domain blessing).
GDAL's top-level `LICENSE.TXT` (`<kit>/licenses/gdal.txt`) already includes
verbatim notices for `minizip` (Info-ZIP), `flatgeobuf` + `Flatbush` (ISC),
`flatbuffers` (Apache-2.0), `ogr/ogrsf_frmts/dxf/intronurbs.cpp` (David F.
Rogers), and `port/cpl_float.cpp` (Industrial Light & Magic).

| Notice ID | Component | Version | License (Selected) | Staged Kit Path | Upstream / Repo Source |
| --- | --- | --- | --- | --- | --- |
| `duckdb/alp` | ALP | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/alp.txt` | `duckdb`: `src/include/duckdb/storage/compression/alp/algorithm/LICENSE` |
| `duckdb/icu` | ICU | `66.1` | `ICU` | `licenses/vendored/duckdb/icu.txt` | `duckdb`: `extension/icu/third_party/icu/LICENSE` |
| `duckdb/brotli` | Brotli | `1.1.0` | `MIT` | `licenses/vendored/duckdb/brotli.txt` | `duckdb`: `third_party/brotli/LICENSE` |
| `duckdb/concurrentqueue` | moodycamel::ConcurrentQueue | `vendored@duckdb/d8cdaa33fda8` | `BSD-2-Clause` | `licenses/vendored/duckdb/concurrentqueue.txt` | `duckdb`: `third_party/concurrentqueue/LICENSE` |
| `duckdb/fast_float` | fast_float | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/fast_float.txt` | `duckdb`: `third_party/fast_float/LICENSE` |
| `duckdb/fastpforlib` | FastPFor | `vendored@duckdb/d8cdaa33fda8` | `Apache-2.0` | `licenses/vendored/duckdb/fastpforlib.txt` | `duckdb`: `third_party/fastpforlib/LICENSE` |
| `duckdb/fmt` | {fmt} | `6.1.2` | `MIT` | `licenses/vendored/duckdb/fmt.txt` | `duckdb`: `third_party/fmt/LICENSE` |
| `duckdb/fsst` | FSST | `20190218` | `MIT` | `licenses/vendored/duckdb/fsst.txt` | `duckdb`: `third_party/fsst/LICENSE` |
| `duckdb/httplib` | cpp-httplib | `0.27.0` | `MIT` | `licenses/vendored/duckdb/httplib.txt` | `duckdb`: `third_party/httplib/LICENSE` |
| `duckdb/hyperloglog` | HyperLogLog (Art.sy wrapper `LICENSE`; compiled Redis HyperLogLog and SDSLib BSD-3-Clause notices are in `duckdb/embedded-code`) | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/hyperloglog.txt` | `duckdb`: `third_party/hyperloglog/LICENSE` |
| `duckdb/jaro_winkler` | jaro_winkler | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/jaro_winkler.txt` | `duckdb`: `third_party/jaro_winkler/LICENSE` |
| `duckdb/libpg_query` | libpg_query | `vendored@duckdb/d8cdaa33fda8` | `BSD-3-Clause` | `licenses/vendored/duckdb/libpg_query.txt` | `duckdb`: `third_party/libpg_query/LICENSE` |
| `duckdb/lz4` | LZ4 | `1.9.4` | `BSD-2-Clause` | `licenses/vendored/duckdb/lz4.txt` | `duckdb`: `third_party/lz4/LICENSE` |
| `duckdb/mbedtls` | Mbed TLS | `3.6.4` | `Apache-2.0` (selected from `Apache-2.0 OR GPL-2.0-or-later`) | `licenses/vendored/duckdb/mbedtls.txt` | `duckdb`: `third_party/mbedtls/LICENSE` |
| `duckdb/miniz` | miniz | `10.0.3` | `MIT` | `licenses/vendored/duckdb/miniz.txt` | `duckdb`: `third_party/miniz/LICENSE` |
| `duckdb/parquet-format` | Apache Parquet Format | `vendored@duckdb/d8cdaa33fda8` | `Apache-2.0` | `licenses/vendored/duckdb/parquet-format.txt` | `duckdb`: `third_party/parquet/LICENSE` |
| `duckdb/pcg` | PCG Random | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/pcg.txt` | `duckdb`: `third_party/pcg/LICENSE` |
| `duckdb/pdqsort` | pdqsort | `vendored@duckdb/d8cdaa33fda8` | `Zlib` | `licenses/vendored/duckdb/pdqsort.txt` | `duckdb`: `third_party/pdqsort/LICENSE` |
| `duckdb/re2` | RE2 | `vendored@duckdb/d8cdaa33fda8` | `BSD-3-Clause` | `licenses/vendored/duckdb/re2.txt` | `duckdb`: `third_party/re2/LICENSE` |
| `duckdb/ska_sort` | ska_sort | `vendored@duckdb/d8cdaa33fda8` | `BSL-1.0` | `licenses/vendored/duckdb/ska_sort.txt` | `duckdb`: `third_party/ska_sort/LICENSE` |
| `duckdb/skiplist` | skiplist | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/skiplist.txt` | `duckdb`: `third_party/skiplist/LICENSE` |
| `duckdb/snappy` | Snappy | `1.2.1 (clang) / 1.1.7` | `BSD-3-Clause` | `licenses/vendored/duckdb/snappy.txt` | `duckdb`: `third_party/snappy/LICENSE` |
| `duckdb/tdigest` | t-digest | `vendored@duckdb/d8cdaa33fda8` | `Apache-2.0` | `licenses/vendored/duckdb/tdigest.txt` | `duckdb`: `third_party/tdigest/LICENSE` |
| `duckdb/tdigest-notices` | t-digest Notices | `vendored@duckdb/d8cdaa33fda8` | `Apache-2.0` | `licenses/vendored/duckdb/tdigest-notices.txt` | `duckdb`: `third_party/tdigest/NOTICES` |
| `duckdb/thrift` | Apache Thrift | `vendored@duckdb/d8cdaa33fda8` | `Apache-2.0` | `licenses/vendored/duckdb/thrift.txt` | `duckdb`: `third_party/thrift/thrift/LICENSE` |
| `duckdb/utf8proc` | utf8proc | `2.9.0` | `MIT` | `licenses/vendored/duckdb/utf8proc.txt` | `duckdb`: `third_party/utf8proc/LICENSE` |
| `duckdb/vergesort` | vergesort | `vendored@duckdb/d8cdaa33fda8` | `MIT` | `licenses/vendored/duckdb/vergesort.txt` | `duckdb`: `third_party/vergesort/LICENSE` |
| `duckdb/yyjson` | yyjson | `0.9.0` | `MIT` | `licenses/vendored/duckdb/yyjson.txt` | `duckdb`: `third_party/yyjson/LICENSE` |
| `duckdb/zstd` | Zstandard | `1.5.6` | `BSD-3-Clause` | `licenses/vendored/duckdb/zstd.txt` | `duckdb`: `third_party/zstd/LICENSE` |
| `duckdb/embedded-code` | Embedded third-party code (PostgreSQL parser, Redis HyperLogLog & SDSLib, Lucent `rune.cc`, Salesforce merge-sort-tree, `robin-hood-hashing` `3.11.5`, `libdivsufsort-lite`, Apache Arrow `nanoarrow`) | `vendored@duckdb/d8cdaa33fda8` | `PostgreSQL AND BSD-3-Clause AND MIT AND Apache-2.0 AND LicenseRef-Lucent` | `licenses/vendored/duckdb/embedded-code.txt` | `apps/desktop/native/duckdb/licenses/duckdb-embedded.txt` |
| `duckdb-spatial/yyjson` | yyjson (spatial) | `0.6.0` | `MIT` | `licenses/vendored/duckdb-spatial/yyjson.txt` | `duckdb-spatial`: `src/third_party/yyjson/LICENSE` |
| `duckdb-spatial/shapelib` | Shapelib | `vendored@duckdb-spatial/eb1e57c9d92c` | `MIT` (selected from `MIT OR LGPL-2.0-or-later`) | `licenses/vendored/duckdb-spatial/shapelib.txt` | `duckdb-spatial`: `src/third_party/shapelib/LICENSE-MIT` |
| `duckdb-spatial/protozero` | protozero | `1.7.1` | `BSD-2-Clause` | `licenses/vendored/duckdb-spatial/protozero.txt` | `apps/desktop/native/duckdb/licenses/protozero.txt` |
| `geos/ryu` | Ryu | `vendored@geos/7db6f62d5022` | `Apache-2.0` (selected from `Apache-2.0 OR Boost-1.0`) | `licenses/vendored/geos/ryu.txt` | `geos`: `src/deps/ryu/LICENSE` |
| `geos/ryu-apache2` | Ryu (Apache-2.0 text) | `vendored@geos/7db6f62d5022` | `Apache-2.0` | `licenses/vendored/geos/ryu-apache2.txt` | `geos`: `src/deps/ryu/LICENSE-Apache2` |
| `geos/nlohmann-json` | nlohmann/json (GEOS) | `3.11.3` | `MIT` | `licenses/vendored/geos/nlohmann-json.txt` | `apps/desktop/native/duckdb/licenses/geos-nlohmann-json.txt` |
| `proj/nlohmann-json` | nlohmann/json (PROJ) | `3.9.1` | `MIT` | `licenses/vendored/proj/nlohmann-json.txt` | `apps/desktop/native/duckdb/licenses/nlohmann-json.txt` |
| `proj/lrucache11` | LRUCache11 | `vendored@proj/9.1.1` | `ISC` | `licenses/vendored/proj/lrucache11.txt` | `apps/desktop/native/duckdb/licenses/lrucache11.txt` |
| `proj/geodesic` | GeographicLib geodesic (C) | `2.0.0` | `MIT` | `licenses/vendored/proj/geodesic.txt` | `apps/desktop/native/duckdb/licenses/proj-geodesic.txt` |
| `proj/dropbox-nn` | dropbox::oxygen::nn | `vendored@proj/9.1.1` | `Apache-2.0` | `licenses/vendored/proj/dropbox-nn.txt` | `apps/desktop/native/duckdb/licenses/proj-dropbox-nn.txt` |
| `proj/patterson` | Patterson Cylindrical projection | `vendored@proj/9.1.1` | `Apache-2.0` | `licenses/vendored/proj/patterson.txt` | `apps/desktop/native/duckdb/licenses/proj-patterson.txt` |
| `gdal/json-c` | json-c | `0.15.0` | `MIT` | `licenses/vendored/gdal/json-c.txt` | `gdal`: `ogr/ogrsf_frmts/geojson/libjson/COPYING` |
| `gdal/pmtiles` | PMTiles | `vendored@gdal/v3.8.5` | `BSD-3-Clause` | `licenses/vendored/gdal/pmtiles.txt` | `gdal`: `ogr/ogrsf_frmts/pmtiles/pmtiles/LICENSE` |
| `gdal/fast_float` | fast_float (GDAL) | `fe571b1da7f9` | `MIT` | `licenses/vendored/gdal/fast_float.txt` | `gdal`: `third_party/fast_float/LICENSE-MIT` |
| `gdal/libtiff` | libtiff | `4.6.0` | `libtiff AND BSD-4-Clause AND MIT` | `licenses/vendored/gdal/libtiff.txt` | `apps/desktop/native/duckdb/licenses/libtiff.txt` |
| `gdal/libgeotiff` | libgeotiff | `1.7.1` | `MIT AND libgeotiff` | `licenses/vendored/gdal/libgeotiff.txt` | `apps/desktop/native/duckdb/licenses/libgeotiff.txt` |
| `gdal/libopencad` | libOpenCAD | `0.3.4` | `MIT` | `licenses/vendored/gdal/libopencad.txt` | `apps/desktop/native/duckdb/licenses/libopencad.txt` |
| `gdal/mitab` | MITAB | `vendored@gdal/v3.8.5` | `MIT` | `licenses/vendored/gdal/mitab.txt` | `apps/desktop/native/duckdb/licenses/mitab.txt` |
| `gdal/cpl-sha256` | CPL SHA-256 (ulib) | `vendored@gdal/v3.8.5` | `MIT` | `licenses/vendored/gdal/cpl-sha256.txt` | `apps/desktop/native/duckdb/licenses/gdal-cpl-sha256.txt` |
| `gdal/shapelib` | Shapelib (GDAL) | `vendored@gdal/v3.8.5` | `MIT` (selected from `MIT OR LGPL-2.0-or-later`) | `licenses/vendored/gdal/shapelib.txt` | `apps/desktop/native/duckdb/licenses/gdal-shapelib.txt` |
| `gdal/libjpeg12` | Independent JPEG Group libjpeg (12-bit) | `6b` | `IJG` | `licenses/vendored/gdal/libjpeg12.txt` | `gdal`: `frmts/jpeg/libjpeg/README` |
| `gdal/avce00` | AVCE00 | `vendored@gdal/v3.8.5` | `MIT` | `licenses/vendored/gdal/avce00.txt` | `apps/desktop/native/duckdb/licenses/gdal-avce00.txt` |
| `gdal/cpl-recode` | CPL Recode (FLTK UTF-8 / iconv) | `vendored@gdal/v3.8.5` | `ISC` | `licenses/vendored/gdal/cpl-recode.txt` | `apps/desktop/native/duckdb/licenses/gdal-cpl-recode.txt` |
| `gdal/embedded-code` | Embedded third-party code (3i `swq.cpp`, Joshua J Baker `sqlite_rtree_bulk_load.c`) | `vendored@gdal/v3.8.5` | `MIT AND LicenseRef-3i` | `licenses/vendored/gdal/embedded-code.txt` | `apps/desktop/native/duckdb/licenses/gdal-embedded.txt` |

## Component Licenses

### DuckDB (`1.5.5`, MIT)

- Source: `https://github.com/duckdb/duckdb/archive/d8cdaa33fda8df955cc76ef58a280f68f4cd43fa.tar.gz`
- Upstream license file: `LICENSE` (staged at `<kit>/licenses/duckdb.txt`)
- Built-in extensions compiled from this tree: `core_functions`, `icu`,
  `json`, `parquet`.
- Linked vendored and embedded dependencies staged verbatim under
  `<kit>/licenses/vendored/duckdb/` (30 notice files covering the linked
  third-party libraries and embedded code listed in the table above, including
  `alp` and `embedded-code`).

```text
Copyright 2018-2025 Stichting DuckDB Foundation

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### duckdb-spatial (`eb1e57c9d92c`, MIT)

- Source: `https://github.com/duckdb/duckdb-spatial/archive/eb1e57c9d92c0f3f76eb03eaa52c315090f328cc.tar.gz`
- Upstream license file: `LICENSE` (staged at `<kit>/licenses/duckdb-spatial.txt`)
- Bundled third-party components staged verbatim under
  `<kit>/licenses/vendored/duckdb-spatial/`: `yyjson` (MIT), `shapelib` (MIT
  selected from `MIT OR LGPL-2.0-or-later`), and `protozero` `1.7.1`
  (`BSD-2-Clause`, notice committed at
  `apps/desktop/native/duckdb/licenses/protozero.txt`).

```text
Copyright 2018-2025 Stichting DuckDB Foundation

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### GEOS (`3.14.2dev`, port `3.14.1`, LGPL-2.1-only)

- Source: `https://github.com/libgeos/geos/archive/7db6f62d50221a7ccac91c329a9a4fe61d172a56.tar.gz`
- Embedded CAPI version: `3.14.2dev-CAPI-1.20.5`
- Upstream license file: `COPYING` (staged verbatim at `<kit>/licenses/geos.txt`)
- Bundled third-party dependencies staged verbatim under
  `<kit>/licenses/vendored/geos/`: `ryu` (`Apache-2.0` selected from
  `Apache-2.0 OR Boost-1.0`, `ryu.txt` and `ryu-apache2.txt`) and
  `nlohmann/json` `3.11.3` (`MIT`, `nlohmann-json.txt`).

```text
GNU LESSER GENERAL PUBLIC LICENSE
Version 2.1, February 1999

Copyright (C) 1991, 1999 Free Software Foundation, Inc.
51 Franklin Street, Fifth Floor, Boston, MA  02110-1301  USA
Everyone is permitted to copy and distribute verbatim copies
of this license document, but changing it is not allowed.

This library is free software; you can redistribute it and/or
modify it under the terms of the GNU Lesser General Public
License as published by the Free Software Foundation; version
2.1 of the License only.

See <kit>/licenses/geos.txt (verbatim upstream COPYING) or
https://www.gnu.org/licenses/old-licenses/lgpl-2.1.txt for the
complete license terms.
```

### GDAL (`3.8.5`, MIT)

- Source: `https://github.com/OSGeo/gdal/releases/download/v3.8.5/gdal-3.8.5.tar.gz`
- Upstream license file: `LICENSE.TXT` (staged verbatim at
  `<kit>/licenses/gdal.txt`, covering GDAL core plus `minizip`, `flatgeobuf`,
  `Flatbush`, `flatbuffers`, `intronurbs`, and `cpl_float`).
- Linked third-party subcomponents omitted from `LICENSE.TXT` are staged
  verbatim under `<kit>/licenses/vendored/gdal/` (13 notice files): `json-c`
  `0.15.0`, `pmtiles`, `fast_float` `fe571b1da7f9`, `libtiff` `4.6.0`,
  `libgeotiff` `1.7.1`, `libopencad` `0.3.4`, `mitab`, `cpl-sha256`,
  `shapelib` (MIT selected), `libjpeg12` `6b` (IJG), `avce00`, `cpl-recode`
  (ISC), and `embedded-code` (3i, Joshua J Baker).

```text
GDAL/OGR General (MIT)

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files (the "Software"),
to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included
in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

### PROJ (`9.1.1`, MIT)

- Source: `https://github.com/OSGeo/PROJ/releases/download/9.1.1/proj-9.1.1.tar.gz`
- Upstream license file: `COPYING` (staged verbatim at `<kit>/licenses/proj.txt`)
- Bundled third-party dependencies staged verbatim under
  `<kit>/licenses/vendored/proj/` (5 notice files): internal `nlohmann/json`
  `3.9.1` (`MIT`), `lrucache11` (`ISC`), GeographicLib `geodesic` `2.0.0`
  (`MIT`), `dropbox::oxygen::nn` (`Apache-2.0`), and Patterson Cylindrical
  projection (`Apache-2.0`).
- Includes the offline coordinate reference database (`share/proj/proj.db`)
  generated from the pinned PROJ `9.1.1` source tree.

```text
All source, data files and other contents of the PROJ package are
available under the following terms. Copyright information can be found
in source files.

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files (the "Software"),
to deal in the Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included
in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

### SQLite (`3.49.1`, Public Domain)

- Source: `https://sqlite.org/2025/sqlite-autoconf-3490100.tar.gz`
- Notice file staged at `<kit>/licenses/sqlite3.txt`

```text
SQLite is in the Public Domain.
https://www.sqlite.org/copyright.html

The author disclaims copyright to this source code. In place of a legal
notice, here is a blessing:
  May you do good and not evil.
  May you find forgiveness for yourself and forgive others.
  May you share freely, never taking more than you give.
```

### Expat (`2.7.3`, MIT)

- Source: `https://github.com/libexpat/libexpat/releases/download/R_2_7_3/expat-2.7.3.tar.gz`
- Upstream license file: `COPYING` (staged verbatim at `<kit>/licenses/expat.txt`)

```text
Copyright (c) 1998-2000 Thai Open Source Software Center Ltd and Clark Cooper
Copyright (c) 2001-2025 Expat maintainers

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be included
in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

### zlib (`1.3.1`, Zlib)

- Source: `https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.gz`
- Upstream license file: `LICENSE` (staged verbatim at `<kit>/licenses/zlib.txt`)

```text
Copyright notice:

 (C) 1995-2022 Jean-loup Gailly and Mark Adler

  This software is provided 'as-is', without any express or implied
  warranty.  In no event will the authors be held liable for any damages
  arising from the use of this software.

  Permission is granted to anyone to use this software for any purpose,
  including commercial applications, and to alter it and redistribute it
  freely, subject to the following restrictions:

  1. The origin of this software must not be misrepresented; you must not
     claim that you wrote the original software. If you use this software
     in a product, an acknowledgment in the product documentation would be
     appreciated but is not required.
  2. Altered source versions must be plainly marked as such, and must not be
     misrepresented as being the original software.
  3. This notice may not be removed or altered from any source distribution.

  Jean-loup Gailly        Mark Adler
  jloup@gzip.org          madler@alumni.caltech.edu
```

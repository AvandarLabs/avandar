# Third-Party Native Library Notices (Avandar Desktop DuckDB Kit)

This file lists the third-party native libraries, pinned source references,
cryptographic digests, licenses, and LGPL relinking notices for the static
DuckDB and spatial native kit built by `apps/desktop/native/duckdb/build.mjs`
and pinned in `apps/desktop/native/duckdb/inputs.json`.

Every built kit also copies the verbatim upstream license file for each
component into `<kit>/licenses/<component>.txt` and records its path in
`<kit>/kit.json`. Release packaging must ship this notice file alongside the
verbatim upstream license files from `<kit>/licenses/`.

## Component Inventory and Source Provenance

| Component | Version | Pinned Ref / Commit | License | Upstream Archive URL |
| --- | --- | --- | --- | --- |
| `duckdb` (includes `core_functions`, `icu`, `json`, `parquet`) | `1.5.5` | `d8cdaa33fda8df955cc76ef58a280f68f4cd43fa` | MIT | `https://github.com/duckdb/duckdb/archive/d8cdaa33fda8df955cc76ef58a280f68f4cd43fa.tar.gz` |
| `duckdb-spatial` (includes bundled `yyjson`, `protozero`, `shapelib`) | `eb1e57c9d92c` | `eb1e57c9d92c0f3f76eb03eaa52c315090f328cc` | MIT | `https://github.com/duckdb/duckdb-spatial/archive/eb1e57c9d92c0f3f76eb03eaa52c315090f328cc.tar.gz` |
| `geos` | `3.14.1` (CAPI `3.14.2dev-CAPI-1.20.5`) | `7db6f62d50221a7ccac91c329a9a4fe61d172a56` | LGPL-2.1-only | `https://github.com/libgeos/geos/archive/7db6f62d50221a7ccac91c329a9a4fe61d172a56.tar.gz` |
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
   `libduckdb.a`, `libspatial_extension.a`, or `libgdal.a`.
2. **Corresponding source code:** The exact GEOS source commit used for this
   build is `libgeos/geos` commit `7db6f62d50221a7ccac91c329a9a4fe61d172a56`
   (`geos-3.14.1.tar.gz`, SHA-256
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

## Component Licenses

### DuckDB (`1.5.5`, MIT)

- Source: `https://github.com/duckdb/duckdb/archive/d8cdaa33fda8df955cc76ef58a280f68f4cd43fa.tar.gz`
- Upstream license file: `LICENSE` (staged at `<kit>/licenses/duckdb.txt`)
- Built-in extensions compiled from this tree: `core_functions`, `icu`,
  `json`, `parquet`.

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

DuckDB also incorporates vendored third-party components (including ICU data
and Parquet/compression support) whose upstream notices are preserved inside
the pinned DuckDB `1.5.5` source archive (`third_party/`).

### duckdb-spatial (`eb1e57c9d92c`, MIT)

- Source: `https://github.com/duckdb/duckdb-spatial/archive/eb1e57c9d92c0f3f76eb03eaa52c315090f328cc.tar.gz`
- Upstream license file: `LICENSE` (staged at `<kit>/licenses/duckdb-spatial.txt`)
- Bundled third-party components in `src/third_party/`: `yyjson` (MIT),
  `protozero` (BSD-2-Clause), and `shapelib` (MIT / LGPL-2.0-or-later,
  selected under MIT).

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

### GEOS (`3.14.1`, LGPL-2.1-only)

- Source: `https://github.com/libgeos/geos/archive/7db6f62d50221a7ccac91c329a9a4fe61d172a56.tar.gz`
- Upstream license file: `COPYING` (staged verbatim at `<kit>/licenses/geos.txt`)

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
- Upstream license file: `LICENSE.TXT` (staged verbatim at `<kit>/licenses/gdal.txt`, including all per-driver and third-party subcomponent attributions within the GDAL/OGR source tree).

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

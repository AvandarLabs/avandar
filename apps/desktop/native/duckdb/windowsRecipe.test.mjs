/**
 * Structural tests verifying the Windows MSVC runtime library patch against
 * DuckDB 1.5.5 and checking accuracy of desktop DuckDB build documentation
 * and third-party license notices.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, "../../../..");
const PATCH_PATH = path.join(
  MODULE_DIR,
  "patches",
  "duckdb-msvc-runtime-library.patch",
);
const DOC_PATH = path.join(
  REPO_ROOT,
  "docs",
  "architecture",
  "desktop-duckdb-build.md",
);
const NOTICE_PATH = path.join(MODULE_DIR, "NOTICE.md");

describe("Windows recipe patch and desktop DuckDB documentation accuracy", () => {
  it("applies duckdb-msvc-runtime-library.patch cleanly to DuckDB 1.5.5 CMakeLists.txt", (t) => {
    assert.ok(fs.existsSync(PATCH_PATH), "Missing Windows CRT patch file");
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "duckdb-win-patch-"));
    t.after(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const duckdbTar = path.join(
      REPO_ROOT,
      ".temp",
      "desktop-duckdb",
      "sources",
      "duckdb-1.5.5.tar.gz",
    );
    let cmakePath;
    if (fs.existsSync(duckdbTar)) {
      const topDir = execFileSync("tar", ["-tzf", duckdbTar], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      })
        .split("\n")[0]
        .split("/")[0];
      execFileSync("tar", [
        "-xzf",
        duckdbTar,
        "-C",
        tempDir,
        `${topDir}/CMakeLists.txt`,
      ]);
      cmakePath = path.join(tempDir, topDir, "CMakeLists.txt");
    } else {
      cmakePath = path.join(tempDir, "CMakeLists.txt");
      fs.writeFileSync(
        cmakePath,
        [
          "set(CMAKE_VERBOSE_MAKEFILE OFF)",
          "set(CMAKE_POSITION_INDEPENDENT_CODE ON)",
          "set(CMAKE_MACOSX_RPATH 1)",
          'set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")',
          "",
        ].join("\n"),
      );
    }

    execFileSync("patch", ["-p1", "-N", "-i", PATCH_PATH], {
      cwd: path.dirname(cmakePath),
    });
    const patched = fs.readFileSync(cmakePath, "utf8");
    assert.match(patched, /if\(NOT DEFINED CMAKE_MSVC_RUNTIME_LIBRARY\)/);
  });

  it("documents libduckdb_static, Rust 1.10505.0 contract, embedded PROJ, Windows CRT patch, and vendored notices", () => {
    const doc = fs.readFileSync(DOC_PATH, "utf8");
    assert.match(doc, /libduckdb_static\.a/);
    assert.match(doc, /duckdb_static\.lib/);
    assert.match(doc, /=1\.10505\.0/);
    assert.match(doc, /DUCKDB_NO_PKG_CONFIG=1/);
    assert.match(doc, /MACOSX_DEPLOYMENT_TARGET=15\.0/);
    assert.match(doc, /NODE_BIN="\$\(command -v node\)"/);
    assert.match(doc, /3\.14\.2dev/);
    assert.match(doc, /memvfs/);
    assert.match(doc, /OGR_ENABLE_DRIVER_XLSX=OFF/);
    assert.match(doc, /GDAL_AUTOLOAD_PLUGINS=OFF/);
    assert.match(doc, /duckdb-msvc-runtime-library\.patch/);
    assert.match(doc, /CMAKE_MAKE_PROGRAM/);
    assert.match(doc, /dumpbin \/directives/);
    assert.match(doc, /56\.83 MiB/);
    assert.match(doc, /54\.59 MiB/);
    assert.doesNotMatch(doc, /framework=CoreFoundation/);
    assert.doesNotMatch(doc, /framework=SystemConfiguration/);

    const notice = fs.readFileSync(NOTICE_PATH, "utf8");
    assert.match(notice, /libduckdb_static\.a/);
    assert.match(notice, /3\.14\.2dev/);
    assert.match(notice, /mbedtls.*Apache-2\.0/i);
    assert.match(notice, /Apache Thrift|thrift/i);
    assert.match(notice, /protozero/i);
    assert.match(notice, /ryu/i);
    assert.match(notice, /nlohmann/i);
    assert.match(
      notice,
      /62 total\s+notice files: 8\s+top-level and 54 vendored/,
    );
    assert.match(doc, /54 vendored/);
    assert.ok(
      notice.includes(
        "This product includes software developed by the University of California, Berkeley.",
      ),
      "NOTICE.md must include UC Berkeley documentation credit",
    );
    assert.match(
      notice,
      /individual file-level contributor credits\s+under a parent/i,
    );
    assert.doesNotMatch(
      notice,
      /including all per-driver and third-party\s+subcomponent attributions/,
    );
    [
      "libtiff",
      "libgeotiff",
      "json-c",
      "pmtiles",
      "libopencad",
      "lrucache11",
      "geodesic",
      "mitab",
      "alp",
      "geos/nlohmann-json",
      "libjpeg12",
      "dropbox-nn",
      "patterson",
      "avce00",
      "cpl-recode",
      "duckdb/embedded-code",
      "gdal/embedded-code",
    ].forEach((requiredNotice) => {
      assert.ok(
        notice.includes(requiredNotice),
        `NOTICE.md must list ${requiredNotice}`,
      );
    });
    assert.doesNotMatch(
      notice,
      /whose upstream notices are preserved inside\s+the pinned DuckDB/,
    );
  });

  it("documents a strict 14-archive Windows CRT dumpbin check and relink CLI --out note", () => {
    const doc = fs.readFileSync(DOC_PATH, "utf8");
    const crtStart = doc.indexOf("### Pre-Link Windows CRT Uniformity Check");
    const crtEnd = doc.indexOf(
      "### Windows Probe Compilation and Offline Verification",
    );
    assert.ok(crtStart !== -1 && crtEnd > crtStart);
    const crtSection = doc.slice(crtStart, crtEnd);

    const expectedWindowsArchives = [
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
      "zlibstatic.lib",
    ];
    expectedWindowsArchives.forEach((archiveName) => {
      assert.ok(
        crtSection.includes(archiveName),
        `Windows CRT check must list ${archiveName} explicitly`,
      );
    });

    assert.match(crtSection, /Test-Path/);
    assert.match(crtSection, /\$LASTEXITCODE\s*-ne\s*0/);
    assert.match(crtSection, /LIBCMT\|LIBCMTD\|MSVCRTD/);
    assert.match(crtSection, /RuntimeLibrary=\(\?:MT\|MTd\|MDd\)/);
    assert.match(crtSection, /\/DEFAULTLIB:"\?MSVCRT/);

    assert.match(doc, /relink\.mjs.*--out/s);
    assert.match(doc, /sanitized JSON|omits absolute paths/i);
  });
});

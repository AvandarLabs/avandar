/**
 * Integration test verifying compiled third-party archive members in a cached
 * kit map to staged non-empty license notices.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { buildKit, DEFAULT_CACHE_DIR } from "../build.mjs";
import { getExpectedLicenseEntriesFromInputs } from "../recipeHelpers.mjs";
import { MODULE_DIR } from "./fixtures.mjs";

/**
 * Registers the compiled archive-to-notice mapping test. Called by
 * `build.test.mjs`.
 */
export function registerArchiveNoticeMappingTests() {
  it("maps compiled third-party archive members in a cached kit to staged non-empty notices", async (t) => {
    const target =
      process.arch === "arm64" ? "aarch64-apple-darwin" : "x86_64-apple-darwin";
    let kit;
    try {
      kit = await buildKit({
        target,
        cacheDir: DEFAULT_CACHE_DIR,
        offline: true,
        cacheOnly: true,
      });
    } catch (error) {
      if (/Cached kit not found/i.test(error?.message ?? "")) {
        t.skip("Cached kit for current inputDigest is not built yet");
        return;
      }
      throw error;
    }

    const archivePaths = [
      kit.library,
      ...kit.linkFlags.filter((flag) => flag.endsWith(".a")),
    ];
    const archiveByName = new Map(
      archivePaths.map((archivePath) => [
        path.basename(archivePath),
        archivePath,
      ]),
    );
    const licenseByName = new Map(
      kit.licenses.map((entry) => [entry.name, entry]),
    );

    const memberMappings = [
      { archive: "libgdal.a", member: "tif_open.c.o", notice: "gdal/libtiff" },
      {
        archive: "libgdal.a",
        member: "geo_new.c.o",
        notice: "gdal/libgeotiff",
      },
      {
        archive: "libgdal.a",
        member: "json_object.c.o",
        notice: "gdal/json-c",
      },
      {
        archive: "libgdal.a",
        member: "ogrpmtilesdriver.cpp.o",
        notice: "gdal/pmtiles",
      },
      {
        archive: "libgdal.a",
        member: "opencad.cpp.o",
        notice: "gdal/libopencad",
      },
      {
        archive: "libgdal.a",
        member: "mitab_feature.cpp.o",
        notice: "gdal/mitab",
      },
      {
        archive: "libgdal.a",
        member: "cpl_sha256.cpp.o",
        notice: "gdal/cpl-sha256",
      },
      {
        archive: "libgdal.a",
        member: "shpopen_wrapper.c.o",
        notice: "gdal/shapelib",
      },
      {
        archive: "libgdal.a",
        member: "jcapimin12.c.o",
        notice: "gdal/libjpeg12",
      },
      { archive: "libgdal.a", member: "avc_bin.cpp.o", notice: "gdal/avce00" },
      {
        archive: "libgdal.a",
        member: "cpl_recode_stub.cpp.o",
        notice: "gdal/cpl-recode",
      },
      {
        archive: "libgdal.a",
        member: "cpl_strtod.cpp.o",
        notice: "gdal/fast_float",
      },
      {
        archive: "libproj.a",
        member: "geodesic.c.o",
        notice: "proj/geodesic",
      },
      {
        archive: "libproj.a",
        member: "patterson.cpp.o",
        notice: "proj/patterson",
      },
      {
        archive: "libproj.a",
        member: "grids.cpp.o",
        notice: "proj/lrucache11",
      },
      {
        archive: "libgeos.a",
        member: "GeoJSONReader.cpp.o",
        notice: "geos/nlohmann-json",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_storage_compression_alp.cpp.o",
        notice: "duckdb/alp",
      },
      {
        archive: "libgdal.a",
        member: "tif_lzw.c.o",
        notice: "gdal/libtiff",
        phrase: "duplicated in all such forms",
      },
      {
        archive: "libgdal.a",
        member: "tif_pixarlog.c.o",
        notice: "gdal/libtiff",
        phrase: "Pixar",
      },
      {
        archive: "libgdal.a",
        member: "tif_luv.c.o",
        notice: "gdal/libtiff",
        phrase: "Greg Ward Larson",
      },
      {
        archive: "libgdal.a",
        member: "tif_fax3.c.o",
        notice: "gdal/libtiff",
        phrase: "Frank D. Cringle",
      },
      {
        archive: "libgdal.a",
        member: "tif_hash_set.c.o",
        notice: "gdal/libtiff",
        phrase: "Even Rouault",
      },
      {
        archive: "libgdal.a",
        member: "mitab_miffile.cpp.o",
        notice: "gdal/mitab",
        phrase: "Stephane Villeneuve",
      },
      {
        archive: "libgdal.a",
        member: "swq.cpp.o",
        notice: "gdal/embedded-code",
        phrase: "name of 3i",
      },
      {
        archive: "libgdal.a",
        member: "wrapper.cpp.o",
        notice: "gdal/embedded-code",
        phrase: "Joshua J Baker",
      },
      {
        archive: "libduckdb_static.a",
        member: "src_backend_parser_scan.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "PostgreSQL Global Development Group",
      },
      {
        archive: "libduckdb_static.a",
        member: "sds.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Salvatore Sanfilippo",
      },
      {
        archive: "libduckdb_static.a",
        member: "rune.cc.o",
        notice: "duckdb/embedded-code",
        phrase: "Lucent Technologies",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_func_window.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "salesforce.com, inc.",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_common.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Martin Ankerl",
      },
      {
        archive: "libduckdb_static.a",
        member: "divsufsort.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Yuta Mori",
      },
      {
        archive: "libduckdb_static.a",
        member: "ub_duckdb_adbc_nanoarrow.cpp.o",
        notice: "duckdb/embedded-code",
        phrase: "Apache Software Foundation",
      },
    ];

    const membersByArchive = new Map();
    const getMembers = (archiveName) => {
      if (!membersByArchive.has(archiveName)) {
        const archivePath = archiveByName.get(archiveName);
        assert.ok(archivePath, `Missing archive in kit: ${archiveName}`);
        const raw = execFileSync("ar", ["-t", archivePath], {
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024,
        });
        membersByArchive.set(
          archiveName,
          new Set(raw.split(/\r?\n/).map((line) => line.trim())),
        );
      }
      return membersByArchive.get(archiveName);
    };

    memberMappings.forEach(({ archive, member, notice, phrase }) => {
      assert.ok(
        getMembers(archive).has(member),
        `Expected compiled member '${member}' in ${archive}`,
      );
      const staged = licenseByName.get(notice);
      assert.ok(staged, `Missing staged notice '${notice}' in kit.licenses`);
      assert.ok(
        fs.existsSync(staged.path),
        `Staged notice file missing on disk: ${staged.path}`,
      );
      assert.ok(
        fs.statSync(staged.path).size > 0,
        `Staged notice file must not be empty: ${staged.path}`,
      );
      if (phrase) {
        assert.ok(
          fs.readFileSync(staged.path, "utf8").includes(phrase),
          `Expected phrase '${phrase}' in staged notice '${notice}'`,
        );
      }
    });

    const dropboxNotice = licenseByName.get("proj/dropbox-nn");
    assert.ok(dropboxNotice, "Missing staged notice 'proj/dropbox-nn'");
    assert.ok(fs.existsSync(dropboxNotice.path));
    assert.ok(fs.statSync(dropboxNotice.path).size > 0);
  });
}

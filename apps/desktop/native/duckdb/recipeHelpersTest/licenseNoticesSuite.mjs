/**
 * Unit tests for vendored third-party license notice inventory and pinned
 * GEOS metadata in `inputs.json` and `recipeHelpers.mjs`.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  getExpectedLicenseEntriesFromInputs,
  getRecipeSha256,
} from "../recipeHelpers.mjs";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const INPUTS_PATH = path.join(MODULE_DIR, "inputs.json");

const REQUIRED_NOTICE_NAMES = [
  "duckdb",
  "duckdb-spatial",
  "geos",
  "gdal",
  "proj",
  "sqlite3",
  "expat",
  "zlib",
  "duckdb/alp",
  "duckdb/icu",
  "duckdb/thrift",
  "duckdb/parquet-format",
  "duckdb/re2",
  "duckdb/zstd",
  "duckdb/mbedtls",
  "duckdb/libpg_query",
  "duckdb/snappy",
  "duckdb/lz4",
  "duckdb/brotli",
  "duckdb/fmt",
  "duckdb/utf8proc",
  "duckdb/tdigest",
  "duckdb/tdigest-notices",
  "duckdb/embedded-code",
  "duckdb-spatial/yyjson",
  "duckdb-spatial/shapelib",
  "duckdb-spatial/protozero",
  "geos/ryu",
  "geos/ryu-apache2",
  "geos/nlohmann-json",
  "proj/nlohmann-json",
  "proj/lrucache11",
  "proj/geodesic",
  "proj/dropbox-nn",
  "proj/patterson",
  "gdal/json-c",
  "gdal/pmtiles",
  "gdal/fast_float",
  "gdal/libtiff",
  "gdal/libgeotiff",
  "gdal/libopencad",
  "gdal/mitab",
  "gdal/cpl-sha256",
  "gdal/shapelib",
  "gdal/libjpeg12",
  "gdal/avce00",
  "gdal/cpl-recode",
  "gdal/embedded-code",
];

const COMMITTED_NOTICE_PHRASES = [
  {
    relPath: "licenses/libtiff.txt",
    phrases: [
      "duplicated in all such forms",
      "Pixar",
      "Greg Ward Larson",
      "Frank D. Cringle",
      "Even Rouault",
      "Permission is hereby granted",
    ],
  },
  {
    relPath: "licenses/mitab.txt",
    phrases: [
      "Daniel Morissette",
      "Stephane Villeneuve",
      "Frank Warmerdam",
      "Even Rouault",
    ],
  },
  {
    relPath: "licenses/gdal-embedded.txt",
    phrases: ["name of 3i", "Joshua J Baker"],
  },
  {
    relPath: "licenses/duckdb-embedded.txt",
    phrases: [
      "PostgreSQL Global Development Group",
      "Regents of the University of California",
      "Salvatore Sanfilippo",
      "Redis Labs",
      "Lucent Technologies",
      "salesforce.com, inc.",
      "Martin Ankerl",
      "Yuta Mori",
      "Apache Software Foundation",
    ],
  },
];

const EXPECTED_UPSTREAM_VERSIONS = {
  "duckdb/icu": "66.1",
  "duckdb/fmt": "6.1.2",
  "duckdb/zstd": "1.5.6",
  "duckdb/brotli": "1.1.0",
  "duckdb/lz4": "1.9.4",
  "duckdb/mbedtls": "3.6.4",
  "duckdb/miniz": "10.0.3",
  "duckdb/utf8proc": "2.9.0",
  "duckdb/httplib": "0.27.0",
  "duckdb/yyjson": "0.9.0",
  "duckdb/snappy": "1.2.1 (clang) / 1.1.7",
  "duckdb/fsst": "20190218",
  "duckdb-spatial/yyjson": "0.6.0",
  "duckdb-spatial/protozero": "1.7.1",
  "geos/nlohmann-json": "3.11.3",
  "proj/nlohmann-json": "3.9.1",
  "proj/geodesic": "2.0.0",
  "gdal/libtiff": "4.6.0",
  "gdal/libgeotiff": "1.7.1",
  "gdal/json-c": "0.15.0",
  "gdal/libopencad": "0.3.4",
  "gdal/fast_float": "fe571b1da7f9",
  "gdal/libjpeg12": "6b",
};

/**
 * Registers license-notice and GEOS pinning unit tests. Called by
 * `recipeHelpers.test.mjs`.
 */
export function registerLicenseNoticeTests() {
  it("pins GEOS 3.14.2dev identity and lists every linked vendored notice", () => {
    const inputs = JSON.parse(fs.readFileSync(INPUTS_PATH, "utf8"));
    const geos = inputs.sources.find((entry) => entry.name === "geos");
    assert.equal(geos.version, "3.14.2dev");
    assert.equal(geos.capiVersion, "3.14.2dev-CAPI-1.20.5");
    assert.equal(geos.portVersion, "3.14.1");

    const expectedLicenses = getExpectedLicenseEntriesFromInputs(inputs);
    assert.equal(expectedLicenses.length, 62);
    const names = expectedLicenses.map((entry) => entry.name);
    REQUIRED_NOTICE_NAMES.forEach((requiredName) => {
      assert.ok(
        names.includes(requiredName),
        `Missing notice entry: ${requiredName}`,
      );
    });

    const entryByName = new Map(
      expectedLicenses.map((entry) => [entry.name, entry]),
    );
    assert.equal(
      entryByName.get("gdal/libtiff")?.license,
      "libtiff AND BSD-4-Clause AND MIT",
    );
    assert.equal(
      entryByName.get("duckdb/embedded-code")?.license,
      "PostgreSQL AND BSD-3-Clause AND MIT AND Apache-2.0 AND LicenseRef-Lucent",
    );
    assert.equal(
      entryByName.get("duckdb/embedded-code")?.version,
      "vendored@duckdb/d8cdaa33fda8",
    );
    assert.equal(
      entryByName.get("gdal/embedded-code")?.license,
      "MIT AND LicenseRef-3i",
    );
    assert.equal(
      entryByName.get("gdal/embedded-code")?.version,
      "vendored@gdal/v3.8.5",
    );
    assert.equal(entryByName.get("duckdb/mbedtls")?.license, "Apache-2.0");

    COMMITTED_NOTICE_PHRASES.forEach(({ relPath, phrases }) => {
      const fullPath = path.join(MODULE_DIR, relPath);
      assert.ok(
        fs.existsSync(fullPath),
        `Committed notice file missing: ${relPath}`,
      );
      const content = fs.readFileSync(fullPath, "utf8");
      phrases.forEach((phrase) => {
        assert.ok(
          content.includes(phrase),
          `Expected phrase '${phrase}' in ${relPath}`,
        );
      });
    });

    Object.entries(EXPECTED_UPSTREAM_VERSIONS).forEach(([name, version]) => {
      assert.equal(
        entryByName.get(name)?.version,
        version,
        `Unexpected version for ${name}`,
      );
    });

    const sourceVersionByName = new Map(
      inputs.sources.map((source) => [source.name, source.version]),
    );
    expectedLicenses
      .filter((entry) => entry.name.includes("/"))
      .forEach((entry) => {
        const parentVersion = sourceVersionByName.get(entry.sourceName);
        assert.notEqual(
          entry.version,
          parentVersion,
          `Vendored notice ${entry.name} must not inherit parent version ${parentVersion}`,
        );
        if (!Object.hasOwn(EXPECTED_UPSTREAM_VERSIONS, entry.name)) {
          assert.match(
            entry.version,
            /^vendored@/,
            `Unversioned snapshot ${entry.name} must use vendored@ prefix`,
          );
        }
      });

    expectedLicenses
      .filter((entry) => entry.repoLicenseFile)
      .forEach((entry) => {
        const fullPath = path.join(MODULE_DIR, entry.repoLicenseFile);
        assert.ok(
          fs.existsSync(fullPath),
          `Missing repo notice file: ${entry.repoLicenseFile}`,
        );
        assert.ok(fs.statSync(fullPath).size > 50);
      });

    const sourcesDir = path.resolve(
      MODULE_DIR,
      "../../../..",
      ".temp",
      "desktop-duckdb",
      "sources",
    );
    if (fs.existsSync(sourcesDir)) {
      const filesBySource = new Map();
      inputs.sources.forEach((source) => {
        const archivePath = path.join(sourcesDir, source.filename);
        if (fs.existsSync(archivePath)) {
          const listing = execFileSync("tar", ["-tzf", archivePath], {
            encoding: "utf8",
            maxBuffer: 64 * 1024 * 1024,
          })
            .split("\n")
            .map((line) => line.replace(/^[^/]+\//, ""));
          filesBySource.set(source.name, new Set(listing));
        }
      });
      expectedLicenses
        .filter((entry) => entry.sourceRelativePath)
        .forEach((entry) => {
          const set = filesBySource.get(entry.sourceName);
          if (set) {
            assert.ok(
              set.has(entry.sourceRelativePath),
              `Missing '${entry.sourceRelativePath}' in ${entry.sourceName} archive`,
            );
          }
        });
    }

    assert.match(getRecipeSha256(), /^[0-9a-f]{64}$/);
  });

  it("rejects vendored notice entries missing explicit versions or reusing parent version", () => {
    assert.throws(() => {
      getExpectedLicenseEntriesFromInputs({
        sources: [
          {
            name: "duckdb",
            version: "1.5.5",
            license: "MIT",
            licenseFile: "LICENSE",
            vendoredNotices: [
              {
                id: "fmt",
                license: "MIT",
                sourceRelativePath: "third_party/fmt/LICENSE",
              },
            ],
          },
        ],
      });
    }, /version/i);

    assert.throws(() => {
      getExpectedLicenseEntriesFromInputs({
        sources: [
          {
            name: "duckdb",
            version: "1.5.5",
            license: "MIT",
            licenseFile: "LICENSE",
            vendoredNotices: [
              {
                id: "fmt",
                version: "1.5.5",
                license: "MIT",
                sourceRelativePath: "third_party/fmt/LICENSE",
              },
            ],
          },
        ],
      });
    }, /parent version|version/i);
  });
}

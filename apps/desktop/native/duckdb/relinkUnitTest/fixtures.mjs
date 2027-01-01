/**
 * Shared real-archive kit and fake GEOS tarball fixture builders for
 * `relink.unit.test.mjs`.
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getExpectedLicenseEntriesFromInputs,
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
} from "../recipeHelpers.mjs";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** Absolute path to `relink.mjs` CLI script. */
export const RELINK_CLI_PATH = path.join(MODULE_DIR, "relink.mjs");

const DEFAULT_INPUTS = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "inputs.json"), "utf8"),
);

/** Mock symbol table matching `validateKit` expectations for fixture kits. */
export const VALID_TEST_SYMBOLS = {
  "libduckdb_static.a": ["_duckdb_open", "_duckdb_query"],
  "libduckdb_generated_extension_loader.a": [
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_22CoreFunctionsExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_16ParquetExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_13JsonExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_12IcuExtensionEEEvv",
    "__ZN6duckdb6DuckDB19LoadStaticExtensionINS_16SpatialExtensionEEEvv",
  ],
  "libspatial_extension.a": ["_spatial_duckdb_cpp_init"],
  "libgdal.a": ["_GDALAllRegister"],
  "libgeos_c.a": ["_GEOSversion", "_GEOSBuffer_r"],
};

const EMBEDDED_ARCHIVE_STRINGS = {
  "libduckdb_static.a": ["v1.4.0", "v1.5.5"],
  "libexpat.a": ["expat_2.7.3"],
  "libz.a": ["deflate 1.3.1 Copyright"],
  "libgdal.a": ["3.8.5"],
  "libproj.a": ["Rel. 9.1.1, December 1st, 2022"],
  "libgeos_c.a": ["3.14.2dev-CAPI-1.20.5"],
  "libsqlite3.a": [
    "2025-02-18 13:38:58 873d4e274b4988d260ba8354a9718324a1c26187a4ab4c1cc0227c03d0f10e70",
  ],
};

function _sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function _sha512(content) {
  return crypto.createHash("sha512").update(content).digest("hex");
}

function _walkFilesRelative(rootDir, currentDir = rootDir) {
  return fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        return _walkFilesRelative(rootDir, fullPath);
      }
      const relativePath = path
        .relative(rootDir, fullPath)
        .split(path.sep)
        .join("/");
      return relativePath === "kit.json" ? [] : [relativePath];
    });
}

function _computeArtifactDigest(kitDir) {
  const hash = crypto.createHash("sha256");
  _walkFilesRelative(kitDir).forEach((relativePath) => {
    const fileBytes = fs.readFileSync(path.join(kitDir, relativePath));
    hash.update(
      `${relativePath}\0${fileBytes.length}\0${_sha256(fileBytes)}\n`,
    );
  });
  return hash.digest("hex");
}

function _compileObjectFile(workDir, name, cSource, arch = "arm64") {
  const sourcePath = path.join(workDir, `${name}.c`);
  const objectPath = path.join(workDir, `${name}.o`);
  fs.writeFileSync(sourcePath, cSource, "utf8");
  const cc = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();
  execFileSync(cc, [
    "-c",
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdk,
    sourcePath,
    "-o",
    objectPath,
  ]);
  return objectPath;
}

/**
 * Builds a synthetic kit populated with real compiled Mach-O `.a` archives
 * containing expected embedded version strings and optional relink symbols.
 * Called by `relink.unit.test.mjs` and `relinkUnitTest/cliAndCompareSuite.mjs`.
 */
export function createRealArchiveKit(rootDir, scratchDir, options = {}) {
  const {
    target = "aarch64-apple-darwin",
    geosDeclaredVersion,
    includeRelinkSymbols = false,
  } = options;
  const arch = target === "aarch64-apple-darwin" ? "arm64" : "x86_64";

  const includeDir = path.join(rootDir, "include");
  const libDir = path.join(rootDir, "lib");
  const projData = path.join(rootDir, "share", "proj");
  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projData, { recursive: true });

  fs.writeFileSync(path.join(includeDir, "duckdb.h"), "/* h */\n");
  fs.writeFileSync(path.join(includeDir, "duckdb.hpp"), "/* hpp */\n");
  fs.writeFileSync(path.join(projData, "proj.db"), "SQLite format 3\0");

  const objScratch = path.join(scratchDir, `objs-${path.basename(rootDir)}`);
  fs.mkdirSync(objScratch, { recursive: true });

  KIT_STATIC_ARCHIVES.forEach((archiveName, index) => {
    const archivePath = path.join(libDir, archiveName);
    const embeddedStrings = EMBEDDED_ARCHIVE_STRINGS[archiveName] ?? [
      archiveName,
    ];
    const stringFuncs = embeddedStrings
      .map(
        (str, strIdx) =>
          `const char *ver_${index}_${strIdx}(void) { return ${JSON.stringify(str)}; }`,
      )
      .join("\n");
    const baseStem = archiveName.replace(/\.a$/, "");
    const extraSymbol =
      archiveName === "libduckdb_generated_extension_loader.a"
        ? [
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_22CoreFunctionsExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_16ParquetExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_13JsonExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_12IcuExtensionEEEvv(void) {}",
            "void _ZN6duckdb6DuckDB19LoadStaticExtensionINS_16SpatialExtensionEEEvv(void) {}",
          ].join("\n")
        : "";
    const relinkSymbolMap = {
      "libduckdb_static.a":
        "void duckdb_open(void) {}\nvoid duckdb_query(void) {}\n",
      "libspatial_extension.a": "void spatial_duckdb_cpp_init(void) {}\n",
      "libgdal.a": "void GDALAllRegister(void) {}\n",
      "libgeos.a": "void _ZN4geos4geom8GeometryC2Ev(void) {}\n",
      "libgeos_c.a": [
        "extern void _ZN4geos4geom8GeometryC2Ev(void);",
        'const char *GEOSversion(void) { _ZN4geos4geom8GeometryC2Ev(); return "3.14.2dev-CAPI-1.20.5"; }',
        "void *GEOS_init_r(void) { return 0; }",
        "void *GEOSBuffer_r(void) { return 0; }",
        "int GEOSIntersects_r(void) { return 0; }",
      ].join("\n"),
    };
    const relinkExtra = includeRelinkSymbols
      ? (relinkSymbolMap[archiveName] ?? "")
      : "";
    const objects = [
      _compileObjectFile(
        objScratch,
        `${baseStem}_a`,
        `${stringFuncs}\n${extraSymbol}\n${relinkExtra}\n`,
        arch,
      ),
      archiveName === "libgdal.a"
        ? _compileObjectFile(
            objScratch,
            `${baseStem}_b`,
            "int gdal_extra_member(void) { return 1; }\n",
            arch,
          )
        : undefined,
    ].filter(Boolean);
    execFileSync("ar", ["rcs", archivePath, ...objects]);
  });

  const expectedLicenses = getExpectedLicenseEntriesFromInputs(DEFAULT_INPUTS);
  const licenses = expectedLicenses.map((entry) => {
    const destinationPath = path.join(rootDir, entry.relativePath);
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, `${entry.name} notice\n`, "utf8");
    const version =
      entry.name === "geos" && geosDeclaredVersion
        ? geosDeclaredVersion
        : entry.version;
    return {
      name: entry.name,
      version,
      license: entry.license,
      path: destinationPath,
    };
  });

  const kit = {
    version: "1.5.5",
    target,
    inputDigest: "b".repeat(64),
    artifactDigest: _computeArtifactDigest(rootDir),
    includeDir,
    library: path.join(libDir, KIT_STATIC_ARCHIVES[0]),
    linkFlags: makeExpectedLinkFlagsFromKitRoot(rootDir),
    extensions: ["core_functions", "icu", "json", "parquet", "spatial"],
    projData,
    licenses,
    sdk: {
      deploymentTarget: "15.0",
      macosSdkVersion: "26.4",
      compilerVersion: "Apple clang version 21.0.0 (test)",
    },
  };

  fs.writeFileSync(
    path.join(rootDir, "kit.json"),
    `${JSON.stringify(kit, null, 2)}\n`,
    "utf8",
  );
  return kit;
}

/**
 * Builds a minimal fake GEOS tarball and matching `inputsOverride` inside
 * `tempDir`. Called by `relink.unit.test.mjs`.
 */
export function makeFakeGeosTarballAndInputs(tempDir) {
  const srcTree = path.join(tempDir, "fake-geos-src", "geos-3.14.2dev");
  fs.mkdirSync(srcTree, { recursive: true });
  fs.writeFileSync(
    path.join(srcTree, "Version.txt"),
    "GEOS_VERSION_MAJOR=3\nGEOS_VERSION_MINOR=14\nGEOS_VERSION_PATCH=2\nGEOS_PATCH_WORD=dev\n",
    "utf8",
  );
  const tarPath = path.join(tempDir, "geos-fake.tar.gz");
  execFileSync("tar", [
    "-czf",
    tarPath,
    "-C",
    path.join(tempDir, "fake-geos-src"),
    "geos-3.14.2dev",
  ]);
  const tarBytes = fs.readFileSync(tarPath);
  const inputsOverride = {
    duckdbVersion: "1.5.5",
    deploymentTarget: "15.0",
    sources: [
      {
        name: "geos",
        version: "3.14.2dev",
        capiVersion: "3.14.2dev-CAPI-1.20.5",
        filename: "geos-fake.tar.gz",
        sha256: _sha256(tarBytes),
        sha512: _sha512(tarBytes),
      },
    ],
  };
  return { tarPath, inputsOverride };
}

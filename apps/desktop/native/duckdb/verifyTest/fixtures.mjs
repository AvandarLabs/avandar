/**
 * Shared synthetic kit, probe binary, and stub dylib fixture builders for
 * `verify.test.mjs`.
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

/** Absolute path to `verify.mjs` CLI script. */
export const VERIFY_CLI_PATH = path.join(MODULE_DIR, "verify.mjs");

const DEFAULT_INPUTS = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "inputs.json"), "utf8"),
);
const DEFAULT_REFERENCE = JSON.parse(
  fs.readFileSync(path.join(MODULE_DIR, "reference-1.5.5.json"), "utf8"),
);

const CPU_TYPE_ARM64 = 0x0100000c;
const CPU_TYPE_X86_64 = 0x01000007;

const VALID_TEST_SYMBOLS = {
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

function _sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function _makeMachOArchive(target) {
  const isArm64 = target === "aarch64-apple-darwin";
  const header = Buffer.alloc(32);
  header.writeUInt32LE(0xfeedfacf, 0);
  header.writeInt32LE(isArm64 ? CPU_TYPE_ARM64 : CPU_TYPE_X86_64, 4);
  header.writeInt32LE(isArm64 ? 0 : 3, 8);
  header.writeUInt32LE(1, 12);

  const memberHeader = Buffer.from(
    `${"stub.o".padEnd(16, " ")}${"0".padEnd(12, " ")}${"0".padEnd(6, " ")}${"0".padEnd(6, " ")}${"100644".padEnd(8, " ")}${String(header.length).padEnd(10, " ")}\`\n`,
    "ascii",
  );
  return Buffer.concat([
    Buffer.from("!<arch>\n", "ascii"),
    memberHeader,
    header,
  ]);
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

function _writeValidProjDb(projDbPath) {
  execFileSync("/usr/bin/sqlite3", [
    projDbPath,
    [
      "CREATE TABLE geodetic_crs (auth_name TEXT, code TEXT);",
      "INSERT INTO geodetic_crs VALUES ('EPSG', '4326');",
      "CREATE TABLE projected_crs (auth_name TEXT, code TEXT);",
      "INSERT INTO projected_crs VALUES ('EPSG', '3857'), ('EPSG', '2263');",
    ].join(" "),
  ]);
}

/**
 * Creates a valid synthetic kit directory and `kit.json` under `rootDir`.
 * Called by `verify.test.mjs` and `verifyTest/gatesSuite.mjs`.
 */
export function makeFixtureKit(rootDir, options = {}) {
  const { target = "aarch64-apple-darwin", junkProjDb = false } = options;

  const includeDir = path.join(rootDir, "include");
  const libDir = path.join(rootDir, "lib");
  const projData = path.join(rootDir, "share", "proj");
  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projData, { recursive: true });

  fs.writeFileSync(path.join(includeDir, "duckdb.h"), "/* h */\n");
  fs.writeFileSync(path.join(includeDir, "duckdb.hpp"), "/* hpp */\n");

  const projDbPath = path.join(projData, "proj.db");
  if (junkProjDb) {
    fs.writeFileSync(
      projDbPath,
      Buffer.concat([
        Buffer.from("SQLite format 3\0", "ascii"),
        Buffer.alloc(4096, 0xaa),
      ]),
    );
  } else {
    _writeValidProjDb(projDbPath);
  }

  const archiveBytes = _makeMachOArchive(target);
  KIT_STATIC_ARCHIVES.forEach((archiveName) => {
    fs.writeFileSync(path.join(libDir, archiveName), archiveBytes);
  });

  const expectedLicenses = getExpectedLicenseEntriesFromInputs(DEFAULT_INPUTS);
  const licenses = expectedLicenses.map((entry) => {
    const destinationPath = path.join(rootDir, entry.relativePath);
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(
      destinationPath,
      `${entry.name} ${entry.license}\n`,
      "utf8",
    );
    return {
      name: entry.name,
      version: entry.version,
      license: entry.license,
      path: destinationPath,
    };
  });

  const artifactDigest = _computeArtifactDigest(rootDir);
  const kit = {
    version: "1.5.5",
    target,
    inputDigest: "a".repeat(64),
    artifactDigest,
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
 * Returns mock `validateKit` symbol and GEOS CAPI inspectors for synthetic
 * kits. Called by `verify.test.mjs` and `verifyTest/gatesSuite.mjs`.
 */
export function makeValidateOptions() {
  return {
    inspectSymbols: (archivePath) =>
      VALID_TEST_SYMBOLS[path.basename(archivePath)] ?? [],
    inspectGeosCapi: () => "3.14.2dev-CAPI-1.20.5",
  };
}

/**
 * Builds a valid stub probe JSON payload matching `reference-1.5.5.json`.
 * Called by `verify.test.mjs` and `verifyTest/gatesSuite.mjs`.
 */
export function makeValidProbePayload(overrides = {}) {
  return {
    duckdbVersion: DEFAULT_REFERENCE.duckdbVersion,
    parquetFixtureBytes: 1234,
    xlsxDriverRegistered: false,
    env: { homeSet: true, extensionDirUnset: true },
    projData: {
      source: "embedded_memvfs",
      projVersion: DEFAULT_REFERENCE.projVersion,
      projCompiledVersion: DEFAULT_REFERENCE.projCompiledVersion,
    },
    loadedExtensions: ["core_functions", "icu", "json", "parquet", "spatial"],
    jsonRows: DEFAULT_REFERENCE.jsonRows,
    monthCounts: DEFAULT_REFERENCE.monthCounts,
    monthBreakdown: DEFAULT_REFERENCE.monthBreakdown,
    x: DEFAULT_REFERENCE.x,
    y: DEFAULT_REFERENCE.y,
    projectedCrsPoint: DEFAULT_REFERENCE.projectedCrsPoint,
    intersects: DEFAULT_REFERENCE.intersects,
    disjointIntersects: DEFAULT_REFERENCE.disjointIntersects,
    bufferArea: DEFAULT_REFERENCE.bufferArea,
    denials: {
      preLockdown: {
        excel: {
          install: { denied: true, reasonCode: "compile_time_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
        httpfs: {
          install: { denied: true, reasonCode: "compile_time_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
        pathLoad: { denied: true, reasonCode: "compile_time_disabled" },
      },
      postLockdown: {
        configLock: { denied: true, reasonCode: "configuration_locked" },
        externalAccess: {
          denied: true,
          reasonCode: "external_access_disabled",
        },
        excel: {
          install: { denied: true, reasonCode: "external_access_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
        httpfs: {
          install: { denied: true, reasonCode: "external_access_disabled" },
          load: { denied: true, reasonCode: "compile_time_disabled" },
        },
      },
    },
    timingsMs: {
      dbInitMs: 1,
      parquetRoundtripMs: 1,
      lockdownMs: 1,
      queriesMs: 1,
      totalMs: 4,
    },
    ...overrides,
  };
}

/**
 * Compiles a tiny C stub binary printing `options.payload` to stdout. Called
 * by `verify.test.mjs` and `verifyTest/gatesSuite.mjs`.
 */
export function compileStubProbeBinary(workDir, options = {}) {
  const {
    name = "stub_probe",
    payload = makeValidProbePayload(),
    exitCode = 0,
    stderrText = "",
    arch = "arm64",
    minos = "15.0",
    linkDylibPath,
  } = options;

  const sourcePath = path.join(workDir, `${name}.c`);
  const binaryPath = path.join(workDir, name);
  const escapedStdout = JSON.stringify(JSON.stringify(payload));
  const escapedStderr = JSON.stringify(stderrText);

  const lines = [
    "#include <stdio.h>",
    ...(linkDylibPath ? ["extern int dep_fn(void);"] : []),
    "int main(void) {",
    ...(linkDylibPath ? ["  volatile int v = dep_fn(); (void)v;"] : []),
    ...(stderrText.length > 0
      ? [`  fprintf(stderr, "%s\\n", ${escapedStderr});`]
      : []),
    ...(exitCode === 0 ? [`  printf("%s\\n", ${escapedStdout});`] : []),
    `  return ${exitCode};`,
    "}",
    "",
  ];
  fs.writeFileSync(sourcePath, lines.join("\n"), "utf8");

  const cc = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();

  execFileSync(cc, [
    "-arch",
    arch,
    `-mmacosx-version-min=${minos}`,
    "-isysroot",
    sdk,
    sourcePath,
    ...(linkDylibPath ? [linkDylibPath] : []),
    "-o",
    binaryPath,
  ]);
  return binaryPath;
}

/**
 * Compiles a tiny signed or unsigned stub dylib inside `workDir`. Called by
 * `verify.test.mjs` and `verifyTest/gatesSuite.mjs`.
 */
export function compileStubDylib(workDir, options = {}) {
  const { name = "libstub_dep.dylib", signed = true, arch = "arm64" } = options;
  const sourcePath = path.join(workDir, `${name}.c`);
  const dylibPath = path.join(workDir, name);
  fs.writeFileSync(sourcePath, "int dep_fn(void) { return 7; }\n", "utf8");

  const cc = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();

  execFileSync(cc, [
    "-shared",
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdk,
    "-install_name",
    dylibPath,
    sourcePath,
    "-o",
    dylibPath,
  ]);
  if (signed) {
    execFileSync("codesign", ["--force", "--sign", "-", dylibPath]);
  } else {
    execFileSync("codesign", ["--remove-signature", dylibPath]);
  }
  return dylibPath;
}

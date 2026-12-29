import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, "../../../..");

/**
 * The only DuckDB release this toolchain supports. Use it to reject kits
 * built from another release or to label results captured from stock DuckDB.
 */
export const DUCKDB_VERSION = "1.5.5";

/**
 * Default directory for downloaded source archives and built kits, used when
 * a caller passes no `cacheDir`. Pass it explicitly to reuse the local kits,
 * for example in tests that run offline.
 */
export const DEFAULT_CACHE_DIR = path.join(
  REPO_ROOT,
  ".temp",
  "desktop-duckdb",
);

/**
 * Default manifest of pinned source archives, digests, and build options.
 * Builds read it when a caller passes no `inputsPath`, for example to find
 * and verify the GEOS source archive.
 */
export const DEFAULT_INPUTS_PATH = path.join(MODULE_DIR, "inputs.json");

/**
 * Default CMake configuration that selects the extensions statically linked
 * into a kit. Its contents are part of the input digest, so editing this file
 * produces a new cache entry.
 */
export const DEFAULT_EXTENSIONS_CMAKE_PATH = path.join(
  MODULE_DIR,
  "extensions.cmake",
);

/**
 * Exact set of extensions every kit must contain, in sorted order. Use it to
 * reject kits with missing or extra extensions and to compare against the
 * sorted extensions a probe reports as loaded.
 */
export const REQUIRED_EXTENSIONS = [
  "core_functions",
  "icu",
  "json",
  "parquet",
  "spatial",
];

const TARGET_CONFIG = {
  "aarch64-apple-darwin": {
    osxArch: "arm64",
    duckdbPlatform: "osx_arm64",
    lipoArch: "arm64",
  },
  "x86_64-apple-darwin": {
    osxArch: "x86_64",
    duckdbPlatform: "osx_amd64",
    lipoArch: "x86_64",
  },
};

/**
 * macOS target triples a kit can be built for. Use this list to tell callers
 * which targets are accepted, for example in CLI help or error messages.
 */
export const SUPPORTED_TARGETS = Object.keys(TARGET_CONFIG);

const KIT_STATIC_ARCHIVES = [
  "libduckdb.a",
  "libduckdb_generated_extension_loader.a",
  "libcore_functions_extension.a",
  "libparquet_extension.a",
  "libjson_extension.a",
  "libicu_extension.a",
  "libspatial_extension.a",
  "libgdal.a",
  "libproj.a",
  "libgeos_c.a",
  "libgeos.a",
  "libexpat.a",
  "libsqlite3.a",
  "libz.a",
];

const REQUIRED_EXTENSION_CLASSES = {
  core_functions: "CoreFunctionsExtension",
  icu: "IcuExtension",
  json: "JsonExtension",
  parquet: "ParquetExtension",
  spatial: "SpatialExtension",
};

const REQUIRED_FRAMEWORKS = ["CoreFoundation", "SystemConfiguration"];

const REQUIRED_SYSTEM_LIBS = ["-liconv", "-lc++"];

const FORBIDDEN_GEOS_HOST_ARCHIVES = [
  "libduckdb.a",
  "libspatial_extension.a",
  "libgdal.a",
];

const OGR_ENABLED_DRIVERS = [
  "MEM",
  "GEOJSON",
  "GML",
  "TAB",
  "SHAPE",
  "KML",
  "VRT",
  "AVC",
  "NTF",
  "LVBAG",
  "S57",
  "CSV",
  "DGN",
  "GMT",
  "TIGER",
  "GEOCONCEPT",
  "GEORSS",
  "DXF",
  "PGDUMP",
  "GPSBABEL",
  "EDIGEO",
  "SXF",
  "OPENFILEGDB",
  "WASP",
  "SELAFIN",
  "JML",
  "VDV",
  "FLATGEOBUF",
  "MAPML",
  "GPX",
  "SVG",
  "SQLITE",
  "GPKG",
  "OSM",
  "XLSX",
  "CAD",
  "ODS",
  "VFK",
  "MVT",
  "PMTILES",
  "JSONFG",
  "GTFS",
];

const OGR_NETWORK_DRIVERS = [
  "AMIGOCLOUD",
  "CARTO",
  "WFS",
  "NGW",
  "ELASTIC",
  "CSW",
  "PLSCENES",
];

const SQLITE_PUBLIC_DOMAIN_NOTICE = [
  "SQLite is in the Public Domain.",
  "https://www.sqlite.org/copyright.html",
  "",
].join("\n");

const LOAD_STATIC_EXTENSION_PATTERN =
  /^_?_ZN6duckdb6DuckDB19LoadStaticExtensionINS_(\d+)([A-Za-z0-9_]+)EEEvv$/;

const EXTENSION_LOAD_PATTERN =
  /^_?_ZN6duckdb(\d+)([A-Za-z0-9_]+)4LoadERNS_15ExtensionLoaderE$/;

function _sha256Buffer(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function _sha256File(filePath) {
  return _sha256Buffer(fs.readFileSync(filePath));
}

function _sha512File(filePath) {
  return crypto
    .createHash("sha512")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

function _canonicalizeJson(value) {
  if (Array.isArray(value)) {
    return value.map((item) => _canonicalizeJson(item));
  }
  if (value !== null && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        if (value[key] !== undefined) {
          acc[key] = _canonicalizeJson(value[key]);
        }
        return acc;
      }, {});
  }
  return value;
}

function _normalizeBuildOptions(rawOptions = {}) {
  return {
    cmakeBuildType: rawOptions.cmakeBuildType ?? "Release",
    extensionStaticBuild: rawOptions.extensionStaticBuild ?? true,
    disableExtensionLoad: rawOptions.disableExtensionLoad ?? true,
    spatialUseGeos: rawOptions.spatialUseGeos ?? true,
    spatialUseNetwork: rawOptions.spatialUseNetwork ?? false,
  };
}

function _getVerifiedSourceRef(inputs, sourceName, topLevelField) {
  const source = inputs.sources.find((entry) => entry.name === sourceName);
  if (!source) {
    return inputs[topLevelField];
  }
  const topLevelValue = inputs[topLevelField];
  if (topLevelValue && source.ref && topLevelValue !== source.ref) {
    throw new Error(
      `Commit ref mismatch for '${sourceName}': top-level '${topLevelField}' (${topLevelValue}) does not match source ref (${source.ref})`,
    );
  }
  const ref = source.ref ?? topLevelValue;
  if (!ref) {
    throw new Error(`Missing commit ref for source '${sourceName}'`);
  }
  return ref;
}

function _getTargetConfig(target) {
  const config = TARGET_CONFIG[target];
  if (!config) {
    throw new Error(
      `Unsupported target '${target}'. Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    );
  }
  return config;
}

function _detectToolchain(deploymentTarget) {
  const ccPath = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const cxxPath = execFileSync("xcrun", ["--find", "clang++"], {
    encoding: "utf8",
  }).trim();
  const compilerOutput = execFileSync(cxxPath, ["--version"], {
    encoding: "utf8",
  });
  const compilerVersion = compilerOutput.split("\n")[0].trim();
  const macosSdkVersion = execFileSync("xcrun", ["--show-sdk-version"], {
    encoding: "utf8",
  }).trim();
  const macosSdkPath = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();

  return {
    compilerVersion,
    macosSdkVersion,
    macosSdkPath,
    ccPath,
    cxxPath,
    deploymentTarget,
  };
}

function _makeInputDigest(options) {
  const {
    target,
    deploymentTarget,
    toolchain,
    extensionsCmakeSha256,
    inputs,
    buildOptions,
  } = options;

  const normalized = _canonicalizeJson({
    schemaVersion: 2,
    duckdbVersion: inputs.duckdbVersion,
    target,
    deploymentTarget,
    compilerVersion: toolchain.compilerVersion,
    macosSdkVersion: toolchain.macosSdkVersion,
    extensions: [...inputs.extensions].sort(),
    buildOptions,
    extensionsCmakeSha256,
    sources: [...inputs.sources]
      .map((source) => ({
        name: source.name,
        version: source.version,
        ref: source.ref ?? source.version,
        filename: source.filename,
        sha256: source.sha256,
      }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  });

  return _sha256Buffer(Buffer.from(JSON.stringify(normalized), "utf8"));
}

function _walkKitFiles(rootDir, currentDir = rootDir) {
  return fs
    .readdirSync(currentDir, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        return _walkKitFiles(rootDir, fullPath);
      }
      const relativePath = path
        .relative(rootDir, fullPath)
        .split(path.sep)
        .join("/");
      if (relativePath === "kit.json") {
        return [];
      }
      return [relativePath];
    });
}

function _makeArtifactDigest(kitDir) {
  const hash = crypto.createHash("sha256");
  _walkKitFiles(kitDir).forEach((relativePath) => {
    const fileBytes = fs.readFileSync(path.join(kitDir, relativePath));
    hash.update(
      `${relativePath}\0${fileBytes.length}\0${_sha256Buffer(fileBytes)}\n`,
    );
  });
  return hash.digest("hex");
}

function _inspectArchiveArchsDefault(archivePath) {
  const raw = execFileSync("lipo", ["-archs", archivePath], {
    encoding: "utf8",
  }).trim();
  return raw.split(/\s+/).filter((token) => token.length > 0);
}

function _inspectArchiveSymbolsDefault(archivePath) {
  const raw = execFileSync("nm", ["-g", "--defined-only", archivePath], {
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.endsWith(":"))
    .map((line) => {
      const parts = line.split(/\s+/);
      return parts[parts.length - 1];
    })
    .filter((symbol) => symbol.length > 0);
}

function _extractExtensionClassesFromSymbols(symbols) {
  const classes = symbols.flatMap((symbol) => {
    const staticMatch = symbol.match(LOAD_STATIC_EXTENSION_PATTERN);
    if (staticMatch && staticMatch[2].length === Number(staticMatch[1])) {
      return [staticMatch[2]];
    }
    const loadMatch = symbol.match(EXTENSION_LOAD_PATTERN);
    if (loadMatch && loadMatch[2].length === Number(loadMatch[1])) {
      return [loadMatch[2]];
    }
    return [];
  });
  return [...new Set(classes)].sort();
}

function _getArchivePathsFromKit(kit) {
  const linkFlagArchives = kit.linkFlags.filter((flag) => flag.endsWith(".a"));
  return [kit.library, ...linkFlagArchives];
}

function _assertPathInsideKitDir(kitDir, candidatePath, label) {
  const resolvedKitDir = path.resolve(kitDir);
  const resolvedCandidate = path.resolve(candidatePath);
  const relativePath = path.relative(resolvedKitDir, resolvedCandidate);
  if (
    relativePath.length === 0 ||
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(
      `Kit manifest path '${label}' (${candidatePath}) must stay inside kit directory (${resolvedKitDir})`,
    );
  }

  if (fs.existsSync(resolvedKitDir) && fs.existsSync(resolvedCandidate)) {
    const realKitDir = fs.realpathSync(resolvedKitDir);
    const realCandidate = fs.realpathSync(resolvedCandidate);
    const realRelative = path.relative(realKitDir, realCandidate);
    if (
      realRelative.length === 0 ||
      realRelative.startsWith("..") ||
      path.isAbsolute(realRelative)
    ) {
      throw new Error(
        `Kit manifest path '${label}' (${candidatePath}) resolves outside kit directory (${realKitDir})`,
      );
    }
  }
}

function _assertKitSchema(kit) {
  if (!kit || typeof kit !== "object") {
    throw new Error("Kit manifest must be an object");
  }

  const requiredStringFields = [
    "version",
    "target",
    "inputDigest",
    "artifactDigest",
    "includeDir",
    "library",
    "projData",
  ];
  requiredStringFields.forEach((field) => {
    if (typeof kit[field] !== "string" || kit[field].length === 0) {
      throw new Error(
        `Kit manifest field '${field}' must be a non-empty string`,
      );
    }
  });

  if (kit.version !== DUCKDB_VERSION) {
    throw new Error(
      `Unsupported DuckDB kit version '${kit.version}': expected '${DUCKDB_VERSION}'`,
    );
  }

  if (!Array.isArray(kit.linkFlags) || kit.linkFlags.length === 0) {
    throw new Error("Kit manifest field 'linkFlags' must be a non-empty array");
  }
  const hasInvalidFlag = kit.linkFlags.some(
    (flag) => typeof flag !== "string" || flag.trim().length === 0,
  );
  if (hasInvalidFlag) {
    throw new Error(
      "Kit manifest field 'linkFlags' must contain only non-empty strings",
    );
  }

  if (!Array.isArray(kit.extensions) || kit.extensions.length === 0) {
    throw new Error(
      "Kit manifest field 'extensions' must be a non-empty array",
    );
  }

  if (!Array.isArray(kit.licenses) || kit.licenses.length === 0) {
    throw new Error("Kit manifest field 'licenses' must be a non-empty array");
  }
  kit.licenses.forEach((entry) => {
    const validEntry =
      entry &&
      typeof entry.name === "string" &&
      entry.name.length > 0 &&
      typeof entry.version === "string" &&
      entry.version.length > 0 &&
      typeof entry.license === "string" &&
      entry.license.length > 0 &&
      typeof entry.path === "string" &&
      entry.path.length > 0;
    if (!validEntry) {
      throw new Error(
        "Kit manifest field 'licenses' entries must define non-empty name, version, license, and path",
      );
    }
  });

  if (!/^[0-9a-f]{64}$/.test(kit.inputDigest)) {
    throw new Error(
      `Kit manifest inputDigest '${kit.inputDigest}' is not a valid SHA-256 digest`,
    );
  }

  if (!/^[0-9a-f]{64}$/.test(kit.artifactDigest)) {
    throw new Error(
      `Kit manifest artifactDigest '${kit.artifactDigest}' is not a valid SHA-256 digest`,
    );
  }
}

function _assertAllowedExtensions(extensions) {
  const normalized = [...extensions].sort();
  const unexpected = normalized.filter(
    (name) => !REQUIRED_EXTENSIONS.includes(name),
  );
  if (unexpected.length > 0) {
    throw new Error(
      `Unexpected extension(s) in kit manifest: ${unexpected.join(", ")}`,
    );
  }

  const missing = REQUIRED_EXTENSIONS.filter(
    (name) => !normalized.includes(name),
  );
  if (missing.length > 0) {
    throw new Error(
      `Missing required extension(s) in kit manifest: ${missing.join(", ")}`,
    );
  }

  if (normalized.length !== REQUIRED_EXTENSIONS.length) {
    throw new Error("Duplicate extension entries found in kit manifest");
  }
}

function _assertLinkFlagsAndArchives(kit) {
  if (path.basename(kit.library) !== KIT_STATIC_ARCHIVES[0]) {
    throw new Error(
      `Core DuckDB archive must be named '${KIT_STATIC_ARCHIVES[0]}', got '${path.basename(kit.library)}'`,
    );
  }

  const linkArchiveNames = kit.linkFlags
    .filter((flag) => flag.endsWith(".a"))
    .map((archivePath) => path.basename(archivePath));

  const missingGeos = ["libgeos_c.a", "libgeos.a"].filter(
    (name) => !linkArchiveNames.includes(name),
  );
  if (missingGeos.length > 0) {
    throw new Error(
      `Kit linkFlags must preserve separate GEOS archive(s): missing ${missingGeos.join(", ")}`,
    );
  }

  const allArchiveNames = [path.basename(kit.library), ...linkArchiveNames];
  const uniqueArchiveNames = new Set(allArchiveNames);
  if (uniqueArchiveNames.size !== allArchiveNames.length) {
    throw new Error(
      "Duplicate static archive entries found in kit library and linkFlags",
    );
  }

  const unexpectedArchives = allArchiveNames.filter(
    (name) => !KIT_STATIC_ARCHIVES.includes(name),
  );
  if (unexpectedArchives.length > 0) {
    throw new Error(
      `Unexpected static archive(s) in kit linkFlags: ${unexpectedArchives.join(", ")}`,
    );
  }

  const missingArchives = KIT_STATIC_ARCHIVES.filter(
    (name) => !uniqueArchiveNames.has(name),
  );
  if (missingArchives.length > 0) {
    throw new Error(
      `Missing required static archive(s) in kit linkFlags: ${missingArchives.join(", ")}`,
    );
  }

  const nonArchiveFlags = kit.linkFlags.filter((flag) => !flag.endsWith(".a"));
  REQUIRED_SYSTEM_LIBS.forEach((flag) => {
    if (!nonArchiveFlags.includes(flag)) {
      throw new Error(`Missing required system linkFlags entry '${flag}'`);
    }
  });

  const declaredFrameworks = nonArchiveFlags.flatMap((flag, index) => {
    if (flag === "-framework" && index + 1 < nonArchiveFlags.length) {
      return [nonArchiveFlags[index + 1]];
    }
    return [];
  });
  REQUIRED_FRAMEWORKS.forEach((framework) => {
    if (!declaredFrameworks.includes(framework)) {
      throw new Error(
        `Missing required macOS framework '${framework}' in kit linkFlags`,
      );
    }
  });

  const allowedNonArchiveTokens = new Set([
    ...REQUIRED_SYSTEM_LIBS,
    "-framework",
    ...REQUIRED_FRAMEWORKS,
  ]);
  const unexpectedFlags = nonArchiveFlags.filter(
    (flag) => !allowedNonArchiveTokens.has(flag),
  );
  if (unexpectedFlags.length > 0) {
    throw new Error(
      `Unexpected linkFlags entries in kit manifest: ${unexpectedFlags.join(", ")}`,
    );
  }
}

function _assertKitContainment(kit, kitDir) {
  _assertPathInsideKitDir(kitDir, kit.library, "library");
  _assertPathInsideKitDir(kitDir, kit.includeDir, "includeDir");
  _assertPathInsideKitDir(kitDir, kit.projData, "projData");

  const expectedLibDir = path.join(path.resolve(kitDir), "lib");
  if (path.dirname(path.resolve(kit.library)) !== expectedLibDir) {
    throw new Error(
      `Kit library (${kit.library}) must reside directly in ${expectedLibDir}`,
    );
  }

  kit.linkFlags
    .filter((flag) => flag.endsWith(".a"))
    .forEach((archivePath) => {
      _assertPathInsideKitDir(kitDir, archivePath, "linkFlags archive");
    });

  kit.licenses.forEach((entry) => {
    _assertPathInsideKitDir(kitDir, entry.path, `license:${entry.name}`);
  });
}

function _assertKitFilesystem(kit) {
  if (!fs.existsSync(kit.includeDir)) {
    throw new Error(`Kit includeDir does not exist: ${kit.includeDir}`);
  }
  ["duckdb.h", "duckdb.hpp"].forEach((header) => {
    const headerPath = path.join(kit.includeDir, header);
    if (!fs.existsSync(headerPath)) {
      throw new Error(`Missing required DuckDB header: ${headerPath}`);
    }
  });

  if (!fs.existsSync(path.join(kit.projData, "proj.db"))) {
    throw new Error(`Missing PROJ database in projData: ${kit.projData}`);
  }

  _getArchivePathsFromKit(kit).forEach((archivePath) => {
    if (!fs.existsSync(archivePath)) {
      throw new Error(`Missing static archive in kit: ${archivePath}`);
    }
  });

  kit.licenses.forEach((entry) => {
    if (!fs.existsSync(entry.path)) {
      throw new Error(
        `Missing license file for '${entry.name}': ${entry.path}`,
      );
    }
  });
}

function _assertKitArchitectures(kit, targetConfig, inspectArchs) {
  _getArchivePathsFromKit(kit).forEach((archivePath) => {
    const archs = inspectArchs(archivePath);
    if (archs.length !== 1 || archs[0] !== targetConfig.lipoArch) {
      throw new Error(
        `Target architecture mismatch for ${path.basename(archivePath)}: expected '${targetConfig.lipoArch}' for target '${kit.target}', got '${archs.join(" ")}'`,
      );
    }
  });
}

function _assertKitSymbols(kit, inspectSymbols) {
  const archiveByName = _getArchivePathsFromKit(kit).reduce(
    (acc, archivePath) => {
      acc[path.basename(archivePath)] = archivePath;
      return acc;
    },
    {},
  );

  const coreSymbols = inspectSymbols(kit.library);
  const hasDuckdbOpen = coreSymbols.some(
    (symbol) => symbol === "_duckdb_open" || symbol === "duckdb_open",
  );
  if (!hasDuckdbOpen) {
    throw new Error(
      `Core DuckDB symbol 'duckdb_open' missing from ${path.basename(kit.library)}`,
    );
  }

  FORBIDDEN_GEOS_HOST_ARCHIVES.forEach((archiveName) => {
    const archivePath = archiveByName[archiveName];
    const symbols =
      archiveName === path.basename(kit.library)
        ? coreSymbols
        : inspectSymbols(archivePath);
    const definesGeos = symbols.some(
      (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
    );
    if (definesGeos) {
      throw new Error(
        `GEOS symbol 'GEOSversion' must not be defined in ${archiveName}; keep GEOS archives separate`,
      );
    }
  });

  const loaderArchive = archiveByName["libduckdb_generated_extension_loader.a"];
  const loaderSymbols = inspectSymbols(loaderArchive);
  const linkedClasses = _extractExtensionClassesFromSymbols(loaderSymbols);
  const allowedClasses = Object.values(REQUIRED_EXTENSION_CLASSES).sort();

  const unexpectedClasses = linkedClasses.filter(
    (className) => !allowedClasses.includes(className),
  );
  if (unexpectedClasses.length > 0) {
    throw new Error(
      `Unexpected extension class(es) linked in extension loader: ${unexpectedClasses.join(", ")}`,
    );
  }

  const missingClasses = allowedClasses.filter(
    (className) => !linkedClasses.includes(className),
  );
  if (missingClasses.length > 0) {
    throw new Error(
      `Missing required extension class(es) in extension loader: ${missingClasses.join(", ")}`,
    );
  }

  const geosCArchive = archiveByName["libgeos_c.a"];
  const geosSymbols = inspectSymbols(geosCArchive);
  const hasGeosVersion = geosSymbols.some(
    (symbol) => symbol === "_GEOSversion" || symbol === "GEOSversion",
  );
  if (!hasGeosVersion) {
    throw new Error("GEOS C API symbol 'GEOSversion' missing from libgeos_c.a");
  }
}

function _runCommand(command, args, options = {}) {
  const { cwd, env, logPrefix = command } = options;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: env ?? process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const stderrChunks = [];
    const stdoutChunks = [];

    child.stdout.on("data", (chunk) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk);
    });
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve({
          stdout: Buffer.concat(stdoutChunks).toString("utf8"),
          stderr: Buffer.concat(stderrChunks).toString("utf8"),
        });
        return;
      }
      const stdoutTail = Buffer.concat(stdoutChunks)
        .toString("utf8")
        .slice(-4000);
      const stderrTail = Buffer.concat(stderrChunks)
        .toString("utf8")
        .slice(-4000);
      reject(
        new Error(
          `${logPrefix} failed with exit code ${code}\nSTDOUT (tail):\n${stdoutTail}\nSTDERR (tail):\n${stderrTail}`,
        ),
      );
    });
  });
}

async function _downloadArchiveDefault(source, destinationPath) {
  const tempPath = `${destinationPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await _runCommand(
      "curl",
      ["-fsSL", "--retry", "3", "-o", tempPath, source.url],
      { logPrefix: `curl ${source.name}` },
    );
    const actualSha256 = _sha256File(tempPath);
    if (actualSha256 !== source.sha256) {
      throw new Error(
        `Source archive digest mismatch for ${source.name}: expected ${source.sha256}, got ${actualSha256}`,
      );
    }
    fs.renameSync(tempPath, destinationPath);
  } catch (error) {
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
    throw error;
  }
}

async function _acquireAndVerifySources(options) {
  const { inputs, cacheDir, offline, downloadArchive } = options;
  const sourcesDir = path.join(cacheDir, "sources");
  fs.mkdirSync(sourcesDir, { recursive: true });

  const verified = {};
  await inputs.sources.reduce(async (previous, source) => {
    await previous;
    const archivePath = path.join(sourcesDir, source.filename);

    if (!fs.existsSync(archivePath)) {
      if (offline) {
        throw new Error(
          `Offline build missing pinned source archive for ${source.name}: ${archivePath}`,
        );
      }
      process.stderr.write(
        `[duckdb-kit] Downloading ${source.name} ${source.version}...\n`,
      );
      await downloadArchive(source, archivePath);
    }

    const actualSha256 = _sha256File(archivePath);
    if (actualSha256 !== source.sha256) {
      throw new Error(
        `Source archive digest mismatch for ${source.name} (${source.filename}): expected ${source.sha256}, got ${actualSha256}`,
      );
    }

    if (source.sha512) {
      const actualSha512 = _sha512File(archivePath);
      if (actualSha512 !== source.sha512) {
        throw new Error(
          `Source archive SHA-512 digest mismatch for ${source.name} (${source.filename}): expected ${source.sha512}, got ${actualSha512}`,
        );
      }
    }

    verified[source.name] = {
      ...source,
      archivePath,
    };
  }, Promise.resolve());

  return verified;
}

async function _extractTarball(archivePath, destinationDir) {
  fs.mkdirSync(destinationDir, { recursive: true });
  await _runCommand("tar", ["-xzf", archivePath, "-C", destinationDir], {
    logPrefix: `tar ${path.basename(archivePath)}`,
  });
  const entries = fs
    .readdirSync(destinationDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory());
  if (entries.length === 1) {
    return path.join(destinationDir, entries[0].name);
  }
  return destinationDir;
}

async function _applyPatchFile(sourceDir, patchPath) {
  await _runCommand("patch", ["-p1", "-N", "-i", patchPath], {
    cwd: sourceDir,
    logPrefix: `patch ${path.basename(patchPath)}`,
  });
}

function _makeBuildEnv(depsPrefix, deploymentTarget) {
  const pkgConfigDir = path.join(depsPrefix, "lib", "pkgconfig");
  return {
    ...process.env,
    MACOSX_DEPLOYMENT_TARGET: deploymentTarget,
    PKG_CONFIG_PATH: pkgConfigDir,
    PKG_CONFIG_LIBDIR: pkgConfigDir,
  };
}

function _makeCommonCmakeArgs(options) {
  const { targetConfig, toolchain, depsPrefix, ninjaPath, buildOptions } =
    options;
  return [
    "-G",
    "Ninja",
    `-DCMAKE_MAKE_PROGRAM=${ninjaPath}`,
    `-DCMAKE_C_COMPILER=${toolchain.ccPath}`,
    `-DCMAKE_CXX_COMPILER=${toolchain.cxxPath}`,
    `-DCMAKE_BUILD_TYPE=${buildOptions.cmakeBuildType}`,
    "-DCMAKE_POLICY_VERSION_MINIMUM=3.5",
    `-DCMAKE_OSX_ARCHITECTURES=${targetConfig.osxArch}`,
    `-DCMAKE_OSX_DEPLOYMENT_TARGET=${toolchain.deploymentTarget}`,
    `-DCMAKE_OSX_SYSROOT=${toolchain.macosSdkPath}`,
    `-DCMAKE_INSTALL_PREFIX=${depsPrefix}`,
    `-DCMAKE_PREFIX_PATH=${depsPrefix}`,
    "-DCMAKE_IGNORE_PREFIX_PATH=/opt/homebrew;/usr/local",
    "-DCMAKE_FIND_USE_SYSTEM_ENVIRONMENT_PATH=OFF",
    "-DCMAKE_FIND_FRAMEWORK=LAST",
    "-DCMAKE_POSITION_INDEPENDENT_CODE=ON",
    "-DBUILD_SHARED_LIBS=OFF",
  ];
}

async function _cmakeConfigureBuildInstall(options) {
  const { name, sourceDir, buildDir, cmakeArgs, env, jobs, targets } = options;
  process.stderr.write(`[duckdb-kit] Building ${name}...\n`);
  await _runCommand("cmake", ["-S", sourceDir, "-B", buildDir, ...cmakeArgs], {
    env,
    logPrefix: `cmake configure ${name}`,
  });

  const buildCommandArgs = ["--build", buildDir, "--parallel", String(jobs)];
  if (targets && targets.length > 0) {
    buildCommandArgs.push("--target", ...targets);
  }
  await _runCommand("cmake", buildCommandArgs, {
    env,
    logPrefix: `cmake build ${name}`,
  });

  if (!targets || targets.length === 0) {
    await _runCommand("cmake", ["--install", buildDir], {
      env,
      logPrefix: `cmake install ${name}`,
    });
  }
}

function _removeDylibsInDir(libDir) {
  if (!fs.existsSync(libDir)) {
    return;
  }
  fs.readdirSync(libDir)
    .filter((fileName) => fileName.includes(".dylib"))
    .forEach((fileName) => {
      fs.rmSync(path.join(libDir, fileName), { force: true });
    });
}

function _makeSqliteConfigHeader() {
  return [
    "#ifndef SQLITE_API",
    "#define SQLITE_API",
    "#endif",
    "#define SQLITE_ENABLE_UNLOCK_NOTIFY 1",
    "#define SQLITE_ENABLE_RTREE 1",
    "#define SQLITE_ENABLE_COLUMN_METADATA 1",
    "#define SQLITE_OS_UNIX 1",
    "",
  ].join("\n");
}

function _makeProbeSource() {
  return `#include "duckdb.hpp"
#include <iostream>
#include <set>
#include <string>

int main(int argc, char **argv) {
  duckdb::DuckDB db(nullptr);
  duckdb::Connection con(db);

  auto version_res = con.Query("SELECT version()");
  if (version_res->HasError()) {
    std::cerr << "version error: " << version_res->GetError() << "\\n";
    return 1;
  }
  std::string version = version_res->GetValue(0, 0).ToString();
  if (version != "v1.5.5") {
    std::cerr << "unexpected version: " << version << "\\n";
    return 2;
  }

  auto ext_res = con.Query(
      "SELECT extension_name FROM duckdb_extensions() WHERE loaded = true ORDER BY extension_name");
  if (ext_res->HasError()) {
    std::cerr << "extensions error: " << ext_res->GetError() << "\\n";
    return 3;
  }
  std::set<std::string> loaded;
  for (duckdb::idx_t i = 0; i < ext_res->RowCount(); i++) {
    loaded.insert(ext_res->GetValue(0, i).ToString());
  }
  std::set<std::string> expected = {"core_functions", "icu", "json", "parquet", "spatial"};
  if (loaded != expected) {
    std::cerr << "loaded extensions mismatch:";
    for (const auto &name : loaded) {
      std::cerr << " " << name;
    }
    std::cerr << "\\n";
    return 4;
  }

  auto proj_res = con.Query(
      "SELECT ST_X(ST_Transform(ST_Point(0, 51.5), 'EPSG:4326', 'EPSG:3857', always_xy := true))");
  if (proj_res->HasError()) {
    std::cerr << "proj error: " << proj_res->GetError() << "\\n";
    return 5;
  }

  auto geos_res = con.Query("SELECT ST_Area(ST_Buffer(ST_Point(0, 0), 2.0))");
  if (geos_res->HasError()) {
    std::cerr << "geos error: " << geos_res->GetError() << "\\n";
    return 6;
  }

  auto json_res = con.Query("SELECT json_extract('{\\"a\\": 42}', '$.a')::INT");
  if (json_res->HasError() || json_res->GetValue(0, 0).GetValue<int32_t>() != 42) {
    std::cerr << "json error: " << json_res->GetError() << "\\n";
    return 7;
  }

  auto icu_res = con.Query(
      "SELECT strftime(TIMESTAMPTZ '2026-01-15 12:00:00+00' AT TIME ZONE 'America/New_York', '%H')");
  if (icu_res->HasError()) {
    std::cerr << "icu error: " << icu_res->GetError() << "\\n";
    return 8;
  }

  if (argc > 1) {
    std::string parquet_path(argv[1]);
    auto copy_res = con.Query("COPY (SELECT 7 AS answer) TO '" + parquet_path + "' (FORMAT PARQUET)");
    if (copy_res->HasError()) {
      std::cerr << "parquet write error: " << copy_res->GetError() << "\\n";
      return 9;
    }
    auto read_res = con.Query("SELECT answer FROM read_parquet('" + parquet_path + "')");
    if (read_res->HasError() || read_res->GetValue(0, 0).GetValue<int32_t>() != 7) {
      std::cerr << "parquet read error: " << read_res->GetError() << "\\n";
      return 10;
    }
  }

  auto install_res = con.Query("INSTALL httpfs");
  if (!install_res->HasError()) {
    std::cerr << "expected INSTALL httpfs to fail when external loading is disabled\\n";
    return 11;
  }

  std::cout << "OK " << version << "\\n";
  return 0;
}
`;
}

async function _verifyLinkedProbe(options) {
  const { stagingDir, targetConfig, toolchain, workDir } = options;
  const probeDir = path.join(workDir, "probe");
  fs.mkdirSync(probeDir, { recursive: true });
  const probeSourcePath = path.join(probeDir, "probe.cpp");
  const probeBinaryPath = path.join(probeDir, "probe");
  fs.writeFileSync(probeSourcePath, _makeProbeSource(), "utf8");

  const libDir = path.join(stagingDir, "lib");
  const archiveFlags = KIT_STATIC_ARCHIVES.map((archiveName) =>
    path.join(libDir, archiveName),
  );
  const compileArgs = [
    "-std=c++17",
    "-O2",
    "-arch",
    targetConfig.osxArch,
    `-mmacosx-version-min=${toolchain.deploymentTarget}`,
    "-isysroot",
    toolchain.macosSdkPath,
    `-I${path.join(stagingDir, "include")}`,
    probeSourcePath,
    ...archiveFlags,
    "-liconv",
    "-framework",
    "CoreFoundation",
    "-framework",
    "SystemConfiguration",
    "-lc++",
    "-o",
    probeBinaryPath,
  ];

  process.stderr.write(
    `[duckdb-kit] Compiling and linking C++ verification probe for ${targetConfig.osxArch}...\n`,
  );
  await _runCommand(toolchain.cxxPath, compileArgs, {
    logPrefix: "clang++ probe",
  });

  const otoolL = execFileSync("otool", ["-L", probeBinaryPath], {
    encoding: "utf8",
  });
  const linkedDylibs = otoolL
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((entry) => entry && entry.length > 0);

  const nonSystemDylibs = linkedDylibs.filter(
    (dylib) =>
      !dylib.startsWith("/usr/lib/") &&
      !dylib.startsWith("/System/Library/Frameworks/"),
  );
  if (nonSystemDylibs.length > 0) {
    throw new Error(
      `Probe binary links non-system dynamic libraries: ${nonSystemDylibs.join(", ")}`,
    );
  }

  const otoolLoad = execFileSync("otool", ["-l", probeBinaryPath], {
    encoding: "utf8",
  });
  const minosMatch = otoolLoad.match(/minos\s+([0-9.]+)/);
  if (!minosMatch || minosMatch[1] !== toolchain.deploymentTarget) {
    throw new Error(
      `Probe deployment target mismatch: expected ${toolchain.deploymentTarget}, got ${minosMatch?.[1] ?? "none"}`,
    );
  }

  const hostArch = process.arch === "arm64" ? "arm64" : "x86_64";
  const canExecute =
    targetConfig.osxArch === hostArch ||
    (hostArch === "arm64" &&
      targetConfig.osxArch === "x86_64" &&
      fs.existsSync("/Library/Apple/usr/libexec/oah/libRosettaRuntime"));

  if (canExecute) {
    process.stderr.write(
      `[duckdb-kit] Executing verification probe for ${targetConfig.osxArch}...\n`,
    );
    const probeParquetPath = path.join(probeDir, "probe.parquet");
    await _runCommand(probeBinaryPath, [probeParquetPath], {
      logPrefix: "probe execution",
    });
  }
}

async function _buildNativeKitDefault(options) {
  const {
    target,
    targetConfig,
    toolchain,
    sources,
    extensionsCmakePath,
    workDir,
    stagingDir,
    inputs,
    buildOptions,
  } = options;

  const ninjaPath = execFileSync("which", ["ninja"], {
    encoding: "utf8",
  }).trim();
  const python3Path = execFileSync("which", ["python3"], {
    encoding: "utf8",
  }).trim();

  const duckdbCommit = _getVerifiedSourceRef(inputs, "duckdb", "duckdbCommit");
  const spatialCommit = _getVerifiedSourceRef(
    inputs,
    "duckdb-spatial",
    "spatialCommit",
  );

  const jobs = Math.max(1, os.cpus().length);
  const srcRoot = path.join(workDir, "src");
  const buildRoot = path.join(workDir, "build");
  const depsPrefix = path.join(workDir, "deps-prefix");
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(srcRoot, { recursive: true });
  fs.mkdirSync(buildRoot, { recursive: true });
  fs.mkdirSync(depsPrefix, { recursive: true });

  const env = _makeBuildEnv(depsPrefix, toolchain.deploymentTarget);
  const commonCmakeArgs = _makeCommonCmakeArgs({
    targetConfig,
    toolchain,
    depsPrefix,
    ninjaPath,
    buildOptions,
  });

  // Extract all verified source archives offline.
  const extracted = {};
  await Object.values(sources).reduce(async (previous, source) => {
    await previous;
    extracted[source.name] = await _extractTarball(
      source.archivePath,
      path.join(srcRoot, source.name),
    );
  }, Promise.resolve());

  const spatialPortsDir = path.join(extracted["duckdb-spatial"], "vcpkg_ports");

  // 1. zlib
  await _cmakeConfigureBuildInstall({
    name: "zlib",
    sourceDir: extracted.zlib,
    buildDir: path.join(buildRoot, "zlib"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DZLIB_BUILD_EXAMPLES=OFF",
      "-DSKIP_INSTALL_FILES=ON",
    ],
    env,
    jobs,
  });
  _removeDylibsInDir(path.join(depsPrefix, "lib"));

  // 2. expat
  const expatCmakeDir = fs.existsSync(
    path.join(extracted.expat, "CMakeLists.txt"),
  )
    ? extracted.expat
    : path.join(extracted.expat, "expat");
  await _cmakeConfigureBuildInstall({
    name: "expat",
    sourceDir: expatCmakeDir,
    buildDir: path.join(buildRoot, "expat"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DEXPAT_BUILD_EXAMPLES=OFF",
      "-DEXPAT_BUILD_TESTS=OFF",
      "-DEXPAT_BUILD_TOOLS=OFF",
      "-DEXPAT_BUILD_DOCS=OFF",
      "-DEXPAT_SHARED_LIBS=OFF",
      "-DEXPAT_BUILD_PKGCONFIG=ON",
    ],
    env,
    jobs,
  });

  // 3. sqlite3 (using duckdb-spatial's port CMakeLists and URI/RTREE flags)
  const sqlitePortDir = path.join(spatialPortsDir, "sqlite3");
  await _applyPatchFile(
    extracted.sqlite3,
    path.join(sqlitePortDir, "add-config-include.patch"),
  );
  fs.copyFileSync(
    path.join(sqlitePortDir, "CMakeLists.txt"),
    path.join(extracted.sqlite3, "CMakeLists.txt"),
  );
  fs.copyFileSync(
    path.join(sqlitePortDir, "sqlite3.pc.in"),
    path.join(extracted.sqlite3, "sqlite3.pc.in"),
  );
  fs.writeFileSync(
    path.join(extracted.sqlite3, "sqlite3-vcpkg-config.h"),
    _makeSqliteConfigHeader(),
    "utf8",
  );
  await _cmakeConfigureBuildInstall({
    name: "sqlite3",
    sourceDir: extracted.sqlite3,
    buildDir: path.join(buildRoot, "sqlite3"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DSQLITE3_SKIP_TOOLS=ON",
      `-DPKGCONFIG_VERSION=${sources.sqlite3.version}`,
    ],
    env,
    jobs,
  });
  fs.copyFileSync(
    path.join(sqlitePortDir, "sqlite3-config.in.cmake"),
    path.join(
      depsPrefix,
      "share",
      "unofficial-sqlite3",
      "unofficial-sqlite3-config.cmake",
    ),
  );

  // 4. geos (kept as separate libgeos.a and libgeos_c.a for LGPL relinking)
  await _cmakeConfigureBuildInstall({
    name: "geos",
    sourceDir: extracted.geos,
    buildDir: path.join(buildRoot, "geos"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DBUILD_ASTYLE=OFF",
      "-DBUILD_DOCUMENTATION=OFF",
      "-DBUILD_GEOSOP=OFF",
      "-DBUILD_TESTING=OFF",
      "-DBUILD_BENCHMARKS=OFF",
    ],
    env,
    jobs,
  });

  // 5. proj (builds libproj.a and share/proj/proj.db offline)
  const projPortDir = path.join(spatialPortsDir, "proj");
  await _applyPatchFile(
    extracted.proj,
    path.join(projPortDir, "fix-proj4-targets-cmake.patch"),
  );
  await _applyPatchFile(
    extracted.proj,
    path.join(projPortDir, "remove-doc.patch"),
  );
  await _cmakeConfigureBuildInstall({
    name: "proj",
    sourceDir: extracted.proj,
    buildDir: path.join(buildRoot, "proj"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DNLOHMANN_JSON_ORIGIN=internal",
      "-DENABLE_CURL=OFF",
      "-DENABLE_TIFF=OFF",
      "-DBUILD_APPS=OFF",
      "-DBUILD_TESTING=OFF",
      "-DEXE_SQLITE3=/usr/bin/sqlite3",
    ],
    env,
    jobs,
  });

  // 6. gdal (static vector drivers, offline, with duckdb-spatial's patches)
  const gdalPortDir = path.join(spatialPortsDir, "gdal");
  const gdalPatches = [
    "find-link-libraries.patch",
    "fix-gdal-target-interfaces.patch",
    "target-is-valid.patch",
    "duckdb_gdal_json.patch",
    "duckdb_gdal_remove_filehandler.patch",
  ];
  await gdalPatches.reduce(async (previous, patchName) => {
    await previous;
    await _applyPatchFile(extracted.gdal, path.join(gdalPortDir, patchName));
  }, Promise.resolve());

  const flatbuffersBase = path.join(
    extracted.gdal,
    "ogr",
    "ogrsf_frmts",
    "flatgeobuf",
    "flatbuffers",
    "base.h",
  );
  if (fs.existsSync(flatbuffersBase)) {
    const original = fs.readFileSync(flatbuffersBase, "utf8");
    fs.writeFileSync(
      flatbuffersBase,
      original.replaceAll('__has_include("absl/strings/string_view.h")', "(0)"),
      "utf8",
    );
  }

  const networkFlag = buildOptions.spatialUseNetwork ? "ON" : "OFF";
  const geosFlag = buildOptions.spatialUseGeos ? "ON" : "OFF";
  const gdalDriverArgs = [
    ...OGR_ENABLED_DRIVERS.map((driver) => `-DOGR_ENABLE_DRIVER_${driver}=ON`),
    ...OGR_NETWORK_DRIVERS.map(
      (driver) => `-DOGR_ENABLE_DRIVER_${driver}=${networkFlag}`,
    ),
  ];

  await _cmakeConfigureBuildInstall({
    name: "gdal",
    sourceDir: extracted.gdal,
    buildDir: path.join(buildRoot, "gdal"),
    cmakeArgs: [
      ...commonCmakeArgs,
      "-DBUILD_DOCS=OFF",
      "-DBUILD_TESTING=OFF",
      "-DBUILD_APPS=OFF",
      "-DBUILD_PYTHON_BINDINGS=OFF",
      "-DGDAL_OBJECT_LIBRARIES_POSITION_INDEPENDENT_CODE=ON",
      "-DGDAL_USE_EXTERNAL_LIBS=OFF",
      "-DGDAL_USE_INTERNAL_LIBS=ON",
      "-DGDAL_USE_ZLIB=ON",
      "-DGDAL_USE_ZLIB_INTERNAL=OFF",
      "-DGDAL_USE_PNG=OFF",
      "-DGDAL_USE_PNG_INTERNAL=OFF",
      "-DGDAL_USE_JPEG=OFF",
      "-DGDAL_USE_JPEG_INTERNAL=OFF",
      "-DGDAL_USE_GIF=OFF",
      "-DGDAL_USE_GIF_INTERNAL=OFF",
      "-DGDAL_USE_QHULL=OFF",
      "-DGDAL_USE_QHULL_INTERNAL=OFF",
      "-DGDAL_USE_LERC=OFF",
      "-DGDAL_USE_LERC_INTERNAL=OFF",
      `-DGDAL_USE_GEOS=${geosFlag}`,
      "-DGDAL_USE_SQLITE3=ON",
      "-DGDAL_USE_EXPAT=ON",
      "-DGDAL_USE_ICONV=ON",
      `-DGDAL_USE_CURL=${networkFlag}`,
      `-DGDAL_USE_OPENSSL=${networkFlag}`,
      "-DGDAL_USE_ARROW=OFF",
      "-DGDAL_USE_HDF5=OFF",
      "-DGDAL_USE_LIBKML=OFF",
      "-DCMAKE_DISABLE_FIND_PACKAGE_Arrow=ON",
      "-DCMAKE_DISABLE_FIND_PACKAGE_HDF5=ON",
      "-DACCEPT_MISSING_SQLITE3_RTREE=ON",
      "-DACCEPT_MISSING_SQLITE3_MUTEX_ALLOC=ON",
      `-DZLIB_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DZLIB_LIBRARY=${path.join(depsPrefix, "lib", "libz.a")}`,
      `-DEXPAT_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DEXPAT_LIBRARY=${path.join(depsPrefix, "lib", "libexpat.a")}`,
      `-DSQLite3_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DSQLite3_LIBRARY=${path.join(depsPrefix, "lib", "libsqlite3.a")}`,
      "-DGDAL_BUILD_OPTIONAL_DRIVERS=OFF",
      "-DOGR_BUILD_OPTIONAL_DRIVERS=OFF",
      ...gdalDriverArgs,
    ],
    env,
    jobs,
  });

  // 7. Patch duckdb-spatial with DuckDB's release patch and build DuckDB.
  const spatialReleasePatchDir = path.join(
    extracted.duckdb,
    ".github",
    "patches",
    "extensions",
    "spatial",
  );
  if (fs.existsSync(spatialReleasePatchDir)) {
    const patchFiles = fs
      .readdirSync(spatialReleasePatchDir)
      .filter((name) => name.endsWith(".patch"))
      .sort();
    await patchFiles.reduce(async (previous, patchName) => {
      await previous;
      await _applyPatchFile(
        extracted["duckdb-spatial"],
        path.join(spatialReleasePatchDir, patchName),
      );
    }, Promise.resolve());
  }

  const duckdbBuildDir = path.join(buildRoot, "duckdb");
  const duckdbCommitShort = duckdbCommit.slice(0, 10);
  await _cmakeConfigureBuildInstall({
    name: `duckdb (${target})`,
    sourceDir: extracted.duckdb,
    buildDir: duckdbBuildDir,
    cmakeArgs: [
      ...commonCmakeArgs,
      `-DPython3_EXECUTABLE=${python3Path}`,
      `-DOVERRIDE_GIT_DESCRIBE=v${inputs.duckdbVersion}-0-g${duckdbCommitShort}`,
      `-DDUCKDB_EXPLICIT_PLATFORM=${targetConfig.duckdbPlatform}`,
      `-DDUCKDB_EXTENSION_CONFIGS=${extensionsCmakePath}`,
      `-DDUCKDB_SPATIAL_SOURCE_DIR=${extracted["duckdb-spatial"]}`,
      `-DDUCKDB_SPATIAL_EXTENSION_VERSION=${spatialCommit}`,
      "-DBUILD_MAIN_DUCKDB_LIBRARY=ON",
      `-DEXTENSION_STATIC_BUILD=${buildOptions.extensionStaticBuild ? "ON" : "OFF"}`,
      `-DDISABLE_EXTENSION_LOAD=${buildOptions.disableExtensionLoad ? "ON" : "OFF"}`,
      "-DBUILD_SHELL=OFF",
      "-DBUILD_UNITTESTS=OFF",
      `-DSPATIAL_USE_GEOS=${geosFlag}`,
      `-DSPATIAL_USE_NETWORK=${networkFlag}`,
      `-DZLIB_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DZLIB_LIBRARY=${path.join(depsPrefix, "lib", "libz.a")}`,
      `-DEXPAT_INCLUDE_DIR=${path.join(depsPrefix, "include")}`,
      `-DEXPAT_LIBRARY=${path.join(depsPrefix, "lib", "libexpat.a")}`,
    ],
    env,
    jobs,
    targets: [
      "duckdb_static",
      "duckdb_generated_extension_loader",
      "core_functions_extension",
      "parquet_extension",
      "json_extension",
      "icu_extension",
      "spatial_extension",
    ],
  });

  // Collect kit outputs into stagingDir.
  const includeDir = path.join(stagingDir, "include");
  const libDir = path.join(stagingDir, "lib");
  const projDataDir = path.join(stagingDir, "share", "proj");
  const licensesDir = path.join(stagingDir, "licenses");
  fs.mkdirSync(includeDir, { recursive: true });
  fs.mkdirSync(libDir, { recursive: true });
  fs.mkdirSync(projDataDir, { recursive: true });
  fs.mkdirSync(licensesDir, { recursive: true });

  const duckdbIncludeSrc = path.join(extracted.duckdb, "src", "include");
  fs.cpSync(
    path.join(duckdbIncludeSrc, "duckdb"),
    path.join(includeDir, "duckdb"),
    { recursive: true },
  );
  ["duckdb.h", "duckdb.hpp", "duckdb_extension.h"].forEach((header) => {
    fs.copyFileSync(
      path.join(duckdbIncludeSrc, header),
      path.join(includeDir, header),
    );
  });

  const archiveSources = {
    "libduckdb.a": path.join(duckdbBuildDir, "src", "libduckdb_static.a"),
    "libduckdb_generated_extension_loader.a": path.join(
      duckdbBuildDir,
      "extension",
      "libduckdb_generated_extension_loader.a",
    ),
    "libcore_functions_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "core_functions",
      "libcore_functions_extension.a",
    ),
    "libparquet_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "parquet",
      "libparquet_extension.a",
    ),
    "libjson_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "json",
      "libjson_extension.a",
    ),
    "libicu_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "icu",
      "libicu_extension.a",
    ),
    "libspatial_extension.a": path.join(
      duckdbBuildDir,
      "extension",
      "spatial",
      "libspatial_extension.a",
    ),
    "libgdal.a": path.join(depsPrefix, "lib", "libgdal.a"),
    "libproj.a": path.join(depsPrefix, "lib", "libproj.a"),
    "libgeos_c.a": path.join(depsPrefix, "lib", "libgeos_c.a"),
    "libgeos.a": path.join(depsPrefix, "lib", "libgeos.a"),
    "libexpat.a": path.join(depsPrefix, "lib", "libexpat.a"),
    "libsqlite3.a": path.join(depsPrefix, "lib", "libsqlite3.a"),
    "libz.a": path.join(depsPrefix, "lib", "libz.a"),
  };

  Object.entries(archiveSources).forEach(([archiveName, srcPath]) => {
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Expected built static archive not found: ${srcPath}`);
    }
    fs.copyFileSync(srcPath, path.join(libDir, archiveName));
  });

  fs.cpSync(path.join(depsPrefix, "share", "proj"), projDataDir, {
    recursive: true,
  });

  const licenses = inputs.sources.map((source) => {
    const destination = path.join(licensesDir, `${source.name}.txt`);
    if (source.licenseFile) {
      const upstreamLicensePath = path.join(
        extracted[source.name],
        source.licenseFile,
      );
      if (!fs.existsSync(upstreamLicensePath)) {
        throw new Error(
          `Expected license file not found for ${source.name}: ${upstreamLicensePath}`,
        );
      }
      fs.copyFileSync(upstreamLicensePath, destination);
    } else {
      fs.writeFileSync(destination, SQLITE_PUBLIC_DOMAIN_NOTICE, "utf8");
    }

    return {
      name: source.name,
      version: source.version,
      license: source.license,
      path: destination,
    };
  });

  await _verifyLinkedProbe({
    stagingDir,
    targetConfig,
    toolchain,
    workDir,
  });

  return {
    extensions: [...inputs.extensions].sort(),
    licenses,
  };
}

function _makeKitManifest(options) {
  const {
    version,
    target,
    inputDigest,
    artifactDigest,
    kitRoot,
    extensions,
    licenses,
    toolchain,
  } = options;

  const libDir = path.join(kitRoot, "lib");
  const linkFlags = [
    ...KIT_STATIC_ARCHIVES.slice(1).map((archiveName) =>
      path.join(libDir, archiveName),
    ),
    "-liconv",
    "-framework",
    "CoreFoundation",
    "-framework",
    "SystemConfiguration",
    "-lc++",
  ];

  const normalizedLicenses = licenses.map((entry) => ({
    name: entry.name,
    version: entry.version,
    license: entry.license,
    path: path.join(kitRoot, "licenses", path.basename(entry.path)),
  }));

  return {
    version,
    target,
    inputDigest,
    artifactDigest,
    includeDir: path.join(kitRoot, "include"),
    library: path.join(libDir, KIT_STATIC_ARCHIVES[0]),
    linkFlags,
    extensions,
    projData: path.join(kitRoot, "share", "proj"),
    licenses: normalizedLicenses,
    sdk: {
      deploymentTarget: toolchain.deploymentTarget,
      macosSdkVersion: toolchain.macosSdkVersion,
      compilerVersion: toolchain.compilerVersion,
    },
  };
}

/**
 * Validates a native DuckDB kit manifest and its on-disk artifacts.
 *
 * Checks schema, allowed extensions, target triple, path containment, exact
 * static archive inventory, Mach-O archive architectures, defined symbols,
 * separate GEOS archives, and the artifact digest. Use before consuming any
 * cached or freshly staged native kit.
 */
export function validateKit(kit, options = {}) {
  const {
    expectedTarget,
    expectedInputDigest,
    expectedKitDir,
    inspectArchs = _inspectArchiveArchsDefault,
    inspectSymbols = _inspectArchiveSymbolsDefault,
  } = options;

  _assertKitSchema(kit);

  const targetConfig = _getTargetConfig(kit.target);
  if (expectedTarget && kit.target !== expectedTarget) {
    throw new Error(
      `Target mismatch: expected '${expectedTarget}', got '${kit.target}'`,
    );
  }

  if (expectedInputDigest && kit.inputDigest !== expectedInputDigest) {
    throw new Error(
      `Input digest mismatch: expected '${expectedInputDigest}', got '${kit.inputDigest}'`,
    );
  }

  _assertAllowedExtensions(kit.extensions);
  _assertLinkFlagsAndArchives(kit);

  const derivedKitDir = path.resolve(path.dirname(path.dirname(kit.library)));
  if (expectedKitDir) {
    const resolvedExpectedKitDir = path.resolve(expectedKitDir);
    if (derivedKitDir !== resolvedExpectedKitDir) {
      throw new Error(
        `Kit directory mismatch: manifest library resides in '${derivedKitDir}', outside expected kit directory '${resolvedExpectedKitDir}'`,
      );
    }
  }

  const kitDir = expectedKitDir ? path.resolve(expectedKitDir) : derivedKitDir;
  _assertKitContainment(kit, kitDir);
  _assertKitFilesystem(kit);
  _assertKitContainment(kit, kitDir);

  const actualArtifactDigest = _makeArtifactDigest(kitDir);
  if (actualArtifactDigest !== kit.artifactDigest) {
    throw new Error(
      `Artifact digest mismatch for cached kit at ${kitDir}: expected ${kit.artifactDigest}, got ${actualArtifactDigest}`,
    );
  }

  _assertKitArchitectures(kit, targetConfig, inspectArchs);
  _assertKitSymbols(kit, inspectSymbols);

  return kit;
}

/**
 * Builds or reuses a verified target-specific native DuckDB and spatial kit.
 *
 * Verifies pinned source SHA-256 digests, checks the target cache, builds
 * offline into a staging directory on a miss, validates every output, and
 * publishes atomically to kit.json.
 */
export async function buildKit(options) {
  const {
    target,
    cacheDir = DEFAULT_CACHE_DIR,
    inputsPath = DEFAULT_INPUTS_PATH,
    extensionsCmakePath = DEFAULT_EXTENSIONS_CMAKE_PATH,
    offline = false,
    inputsOverride,
    toolchainOverride,
    buildRunner = _buildNativeKitDefault,
    downloadArchive = _downloadArchiveDefault,
    inspectArchs = _inspectArchiveArchsDefault,
    inspectSymbols = _inspectArchiveSymbolsDefault,
  } = options ?? {};

  const targetConfig = _getTargetConfig(target);
  const resolvedCacheDir = path.resolve(cacheDir);
  const inputs =
    inputsOverride ?? JSON.parse(fs.readFileSync(inputsPath, "utf8"));
  const buildOptions = _normalizeBuildOptions(inputs.buildOptions);

  _getVerifiedSourceRef(inputs, "duckdb", "duckdbCommit");
  _getVerifiedSourceRef(inputs, "duckdb-spatial", "spatialCommit");

  if (!fs.existsSync(extensionsCmakePath)) {
    if (buildRunner === _buildNativeKitDefault) {
      throw new Error(
        `Missing required extensions CMake configuration file: ${extensionsCmakePath}`,
      );
    }
  }

  const deploymentTarget = inputs.deploymentTarget ?? "15.0";
  const toolchain = toolchainOverride ?? _detectToolchain(deploymentTarget);
  const extensionsCmakeSha256 = fs.existsSync(extensionsCmakePath)
    ? _sha256File(extensionsCmakePath)
    : _sha256Buffer(Buffer.from("", "utf8"));

  const inputDigest = _makeInputDigest({
    target,
    deploymentTarget,
    toolchain,
    extensionsCmakeSha256,
    inputs,
    buildOptions,
  });

  const versionDir = path.join(resolvedCacheDir, target, inputs.duckdbVersion);
  const finalKitDir = path.join(versionDir, inputDigest);
  const finalKitJsonPath = path.join(finalKitDir, "kit.json");

  if (fs.existsSync(finalKitDir)) {
    if (!fs.existsSync(finalKitJsonPath)) {
      throw new Error(
        `Damaged cache entry missing kit.json digest manifest: ${finalKitDir}`,
      );
    }
    let cachedKit;
    try {
      cachedKit = JSON.parse(fs.readFileSync(finalKitJsonPath, "utf8"));
    } catch (error) {
      throw new Error(
        `Damaged cache entry with unreadable kit.json digest manifest: ${error.message}`,
      );
    }
    return validateKit(cachedKit, {
      expectedTarget: target,
      expectedInputDigest: inputDigest,
      expectedKitDir: finalKitDir,
      inspectArchs,
      inspectSymbols,
    });
  }

  const verifiedSources = await _acquireAndVerifySources({
    inputs,
    cacheDir: resolvedCacheDir,
    offline,
    downloadArchive,
  });

  fs.mkdirSync(versionDir, { recursive: true });
  const nonce = crypto.randomBytes(6).toString("hex");
  const stagingDir = path.join(
    versionDir,
    `.staging-${inputDigest.slice(0, 12)}-${process.pid}-${nonce}`,
  );
  const workDir = path.join(
    resolvedCacheDir,
    "work",
    target,
    inputs.duckdbVersion,
    inputDigest,
  );

  fs.mkdirSync(stagingDir, { recursive: true });

  try {
    const buildOutput = await buildRunner({
      target,
      targetConfig,
      toolchain,
      sources: verifiedSources,
      extensionsCmakePath,
      workDir,
      stagingDir,
      inputDigest,
      inputs,
      buildOptions,
    });

    const artifactDigest = _makeArtifactDigest(stagingDir);
    const stagedManifest = _makeKitManifest({
      version: inputs.duckdbVersion,
      target,
      inputDigest,
      artifactDigest,
      kitRoot: stagingDir,
      extensions: buildOutput.extensions,
      licenses: buildOutput.licenses,
      toolchain,
    });

    fs.writeFileSync(
      path.join(stagingDir, "kit.json"),
      `${JSON.stringify(stagedManifest, null, 2)}\n`,
      "utf8",
    );

    validateKit(stagedManifest, {
      expectedTarget: target,
      expectedInputDigest: inputDigest,
      expectedKitDir: stagingDir,
      inspectArchs,
      inspectSymbols,
    });

    const finalManifest = _makeKitManifest({
      version: inputs.duckdbVersion,
      target,
      inputDigest,
      artifactDigest,
      kitRoot: finalKitDir,
      extensions: buildOutput.extensions,
      licenses: buildOutput.licenses,
      toolchain,
    });

    fs.writeFileSync(
      path.join(stagingDir, "kit.json"),
      `${JSON.stringify(finalManifest, null, 2)}\n`,
      "utf8",
    );

    fs.renameSync(stagingDir, finalKitDir);
    fs.rmSync(workDir, { recursive: true, force: true });

    const publishedKit = JSON.parse(fs.readFileSync(finalKitJsonPath, "utf8"));
    return validateKit(publishedKit, {
      expectedTarget: target,
      expectedInputDigest: inputDigest,
      expectedKitDir: finalKitDir,
      inspectArchs,
      inspectSymbols,
    });
  } catch (error) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    throw error;
  }
}

function _parseCliArgs(argv) {
  const parsed = {
    target: undefined,
    cacheDir: DEFAULT_CACHE_DIR,
    offline: false,
    help: false,
  };

  argv.reduce((pendingFlag, token) => {
    if (pendingFlag === "--target") {
      parsed.target = token;
      return undefined;
    }
    if (pendingFlag === "--cache-dir") {
      parsed.cacheDir = token;
      return undefined;
    }
    if (token === "--target" || token === "--cache-dir") {
      return token;
    }
    if (token.startsWith("--target=")) {
      parsed.target = token.slice("--target=".length);
      return undefined;
    }
    if (token.startsWith("--cache-dir=")) {
      parsed.cacheDir = token.slice("--cache-dir=".length);
      return undefined;
    }
    if (token === "--offline") {
      parsed.offline = true;
      return undefined;
    }
    if (token === "--help" || token === "-h") {
      parsed.help = true;
      return undefined;
    }
    throw new Error(`Unknown argument: ${token}`);
  }, undefined);

  return parsed;
}

function _formatUsage() {
  return [
    "Usage: node apps/desktop/native/duckdb/build.mjs --target <triple> [--cache-dir <dir>] [--offline]",
    "",
    `Supported targets: ${SUPPORTED_TARGETS.join(", ")}`,
    "Default cache dir: .temp/desktop-duckdb",
    "",
    "Examples:",
    "  Clean build (arm64):",
    "    node apps/desktop/native/duckdb/build.mjs --target aarch64-apple-darwin",
    "  Warm cached lookup (offline):",
    "    node apps/desktop/native/duckdb/build.mjs --target aarch64-apple-darwin --offline",
    "  Cross-target build (x86_64):",
    "    node apps/desktop/native/duckdb/build.mjs --target x86_64-apple-darwin",
    "",
  ].join("\n");
}

async function _main() {
  const args = _parseCliArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(_formatUsage());
    return;
  }
  if (!args.target) {
    process.stderr.write(_formatUsage());
    process.exitCode = 1;
    return;
  }

  const kit = await buildKit({
    target: args.target,
    cacheDir: args.cacheDir,
    offline: args.offline,
  });
  process.stdout.write(`${JSON.stringify(kit, null, 2)}\n`);
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  _main().catch((error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`);
    process.exitCode = 1;
  });
}

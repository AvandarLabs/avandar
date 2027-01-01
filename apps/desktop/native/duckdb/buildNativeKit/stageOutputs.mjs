/**
 * Staging helpers for DuckDB kit headers, static archives, PROJ data,
 * third-party license notices, and the build-time hardened sandboxed probe.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compileProbe,
  runSandboxedProbe,
  signAndInspectProbe,
} from "../probeRunnerHelpers.mjs";
import {
  getExpectedLicenseEntriesFromInputs,
  KIT_STATIC_ARCHIVES,
  makeExpectedLinkFlagsFromKitRoot,
  SQLITE_PUBLIC_DOMAIN_NOTICE,
} from "../recipeHelpers.mjs";

const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function _copySingleLicenseNotice(entry, extracted, destination) {
  if (entry.repoLicenseFile) {
    const repoPath = path.join(MODULE_DIR, entry.repoLicenseFile);
    if (!fs.existsSync(repoPath)) {
      throw new Error(
        `Expected repo notice file not found for '${entry.name}': ${repoPath}`,
      );
    }
    fs.copyFileSync(repoPath, destination);
    return;
  }
  if (entry.sourceRelativePath) {
    const upstreamPath = path.join(
      extracted[entry.sourceName],
      entry.sourceRelativePath,
    );
    if (!fs.existsSync(upstreamPath)) {
      throw new Error(
        `Expected license file not found for '${entry.name}': ${upstreamPath}`,
      );
    }
    fs.copyFileSync(upstreamPath, destination);
    return;
  }
  if (entry.sourceName === "sqlite3") {
    fs.writeFileSync(destination, SQLITE_PUBLIC_DOMAIN_NOTICE, "utf8");
    return;
  }
  throw new Error(
    `No license source defined for '${entry.name}' in inputs manifest`,
  );
}

/**
 * Stages every top-level and vendored third-party license notice into
 * `stagingDir/licenses` and returns the staged manifest license entries.
 *
 * Called by `buildNativeKit` after staging built archives.
 */
export function stageKitLicenses(inputs, extracted, stagingDir) {
  const expectedEntries = getExpectedLicenseEntriesFromInputs(inputs);
  return expectedEntries.map((entry) => {
    const destination = path.join(stagingDir, entry.relativePath);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    _copySingleLicenseNotice(entry, extracted, destination);

    if (fs.statSync(destination).size <= 0) {
      throw new Error(
        `Staged license notice for '${entry.name}' is empty: ${destination}`,
      );
    }
    return {
      name: entry.name,
      version: entry.version,
      license: entry.license,
      path: destination,
    };
  });
}

function _makeArchiveSourceMap(duckdbBuildDir, depsPrefix) {
  return {
    "libduckdb_static.a": path.join(
      duckdbBuildDir,
      "src",
      "libduckdb_static.a",
    ),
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
}

/**
 * Copies DuckDB headers, static archives, and offline PROJ data into
 * `stagingDir`. Called by `buildNativeKit` after DuckDB compilation.
 */
export function stageKitArtifacts(options) {
  const { extracted, duckdbBuildDir, depsPrefix, stagingDir } = options;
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

  const archiveSources = _makeArchiveSourceMap(duckdbBuildDir, depsPrefix);
  Object.entries(archiveSources).forEach(([archiveName, sourcePath]) => {
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Expected built static archive not found: ${sourcePath}`);
    }
    fs.copyFileSync(sourcePath, path.join(libDir, archiveName));
  });

  fs.cpSync(path.join(depsPrefix, "share", "proj"), projDataDir, {
    recursive: true,
  });
}

function _assertCompiledProbeMatchesTarget(compiled, targetConfig, toolchain) {
  if (compiled.nonSystemDylibs.length > 0) {
    throw new Error(
      `Probe binary links non-system dynamic libraries: ${compiled.nonSystemDylibs.join(", ")}`,
    );
  }
  if (compiled.minos !== toolchain.deploymentTarget) {
    throw new Error(
      `Probe deployment target mismatch: expected ${toolchain.deploymentTarget}, got ${compiled.minos || "none"}`,
    );
  }
  if (
    compiled.archs.length !== 1 ||
    compiled.archs[0] !== targetConfig.lipoArch
  ) {
    throw new Error(
      `Probe architecture mismatch: expected ${targetConfig.lipoArch}, got ${compiled.archs.join(" ")}`,
    );
  }
}

function _canExecuteTargetOnHost(targetConfig) {
  const hostArch = process.arch === "arm64" ? "arm64" : "x86_64";
  return (
    targetConfig.osxArch === hostArch ||
    (hostArch === "arm64" &&
      targetConfig.osxArch === "x86_64" &&
      fs.existsSync("/Library/Apple/usr/libexec/oah/libRosettaRuntime"))
  );
}

/**
 * Compiles, hardened-runtime signs, and executes the standalone probe against
 * staged kit outputs before atomic cache publication.
 *
 * Called by `buildNativeKit` as the final build-time gate.
 */
export async function runBuildTimeSandboxedProbe(options) {
  const { target, targetConfig, toolchain, stagingDir, workDir, inputs } =
    options;
  const probeDir = path.join(workDir, "probe");
  fs.mkdirSync(probeDir, { recursive: true });
  const probeBinaryPath = path.join(probeDir, "probe");

  const stagedProbeKit = {
    target,
    includeDir: path.join(stagingDir, "include"),
    library: path.join(stagingDir, "lib", KIT_STATIC_ARCHIVES[0]),
    linkFlags: makeExpectedLinkFlagsFromKitRoot(stagingDir),
    sdk: { deploymentTarget: toolchain.deploymentTarget },
  };

  process.stderr.write(
    `[duckdb-kit] Compiling and signing sandboxed probe for ${targetConfig.osxArch}...\n`,
  );
  const compiled = await compileProbe(stagedProbeKit, {
    outputPath: probeBinaryPath,
  });
  _assertCompiledProbeMatchesTarget(compiled, targetConfig, toolchain);

  const signInfo = await signAndInspectProbe(probeBinaryPath);
  if (
    !signInfo.signed ||
    !signInfo.strictlyVerified ||
    !signInfo.hasHardenedRuntime ||
    signInfo.validationDisabled
  ) {
    throw new Error(
      `Build-time probe failed hardened runtime signing: ${signInfo.errors.join("; ")}`,
    );
  }

  if (!_canExecuteTargetOnHost(targetConfig)) {
    return;
  }

  const executionMode =
    target === "x86_64-apple-darwin" && process.arch === "arm64"
      ? "rosetta-x86_64"
      : "native";
  process.stderr.write(
    `[duckdb-kit] Executing isolated sandboxed probe for ${targetConfig.osxArch}...\n`,
  );
  const { runResult } = await runSandboxedProbe({
    binaryPath: probeBinaryPath,
    executionMode,
    workDir: probeDir,
  });
  if (runResult.exitCode !== 0 || runResult.signal !== null) {
    throw new Error(
      `Sandboxed build-time probe failed (exit=${String(runResult.exitCode)}, signal=${String(runResult.signal)}): ${runResult.stderr.trim()}`,
    );
  }

  const payload = JSON.parse(runResult.stdout);
  if (payload.duckdbVersion !== `v${inputs.duckdbVersion}`) {
    throw new Error(
      `Build-time probe reported unexpected DuckDB version '${payload.duckdbVersion}'`,
    );
  }
  if (payload.xlsxDriverRegistered !== false) {
    throw new Error(
      "Build-time probe reported forbidden GDAL XLSX driver registered",
    );
  }
}

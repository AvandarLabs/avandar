/**
 * Standalone GEOS-only source rebuild helper for LGPL relinking workflows.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { DEFAULT_CACHE_DIR, DEFAULT_INPUTS_PATH } from "../build.mjs";
import {
  makeBuildEnvFromHost,
  makeGeosCmakeArgs,
  writePrefixMapCmakeFile,
} from "../recipeHelpers.mjs";
import {
  detectToolchain,
  extractGeosCapiVersionFromArchive,
  getTargetConfigFromTarget,
  roundMs,
  runCommand,
  sha256File,
  sha512File,
} from "../toolchainHelpers.mjs";
import {
  assertValidGeosArchivePair,
  getGeosDigestFromPath,
} from "./geosArchives.mjs";

function _assertEmptyOrAbsentOutputDir(resolvedOut) {
  if (!fs.existsSync(resolvedOut)) {
    return;
  }
  const stat = fs.statSync(resolvedOut);
  if (!stat.isDirectory()) {
    throw new Error(
      `outputDir must be empty or absent (existing non-directory): ${resolvedOut}`,
    );
  }
  if (fs.readdirSync(resolvedOut).length > 0) {
    throw new Error(`outputDir must be empty or absent: ${resolvedOut}`);
  }
}

function _resolveAndVerifyGeosTarball(options) {
  const { cacheDir, sourceArchivePath, inputsPath, inputsOverride } = options;
  const inputs =
    inputsOverride ?? JSON.parse(fs.readFileSync(inputsPath, "utf8"));
  const geosSource = inputs.sources.find((entry) => entry.name === "geos");
  if (!geosSource) {
    throw new Error(`GEOS source entry missing from ${inputsPath}`);
  }

  const archivePath = path.resolve(
    sourceArchivePath ?? path.join(cacheDir, "sources", geosSource.filename),
  );
  if (!fs.existsSync(archivePath)) {
    throw new Error(`Pinned GEOS source archive not found: ${archivePath}`);
  }

  const actualSha256 = sha256File(archivePath);
  if (actualSha256 !== geosSource.sha256) {
    throw new Error(
      `GEOS source archive SHA-256 mismatch: expected ${geosSource.sha256}, got ${actualSha256}`,
    );
  }
  if (geosSource.sha512) {
    const actualSha512 = sha512File(archivePath);
    if (actualSha512 !== geosSource.sha512) {
      throw new Error(
        `GEOS source archive SHA-512 mismatch: expected ${geosSource.sha512}, got ${actualSha512}`,
      );
    }
  }
  return { inputs, archivePath };
}

function _applyOptionalGeosPatchWord(sourceDir, patchWord) {
  if (typeof patchWord !== "string" || patchWord.length === 0) {
    return;
  }
  const versionTxtPath = path.join(sourceDir, "Version.txt");
  const versionTxt = fs.readFileSync(versionTxtPath, "utf8");
  const updatedVersionTxt = versionTxt.replace(
    /^GEOS_PATCH_WORD=.*$/m,
    `GEOS_PATCH_WORD=${patchWord}`,
  );
  if (updatedVersionTxt === versionTxt) {
    throw new Error(`Unable to update GEOS_PATCH_WORD in ${versionTxtPath}`);
  }
  fs.writeFileSync(versionTxtPath, updatedVersionTxt, "utf8");
}

/**
 * Rebuilds only GEOS from the pinned source archive into static `libgeos.a`
 * and `libgeos_c.a` archives without recompiling DuckDB, GDAL, or PROJ.
 * Requires an empty or absent `outputDir` and returns `{ installDir, libDir,
 * geosCPath, geosCppPath, geosDigest, geosVersion, buildMs }`.
 *
 * Use it to produce replacement GEOS archives for LGPL relinking workflows.
 */
export async function buildGeosFromSource(options) {
  const {
    target,
    cacheDir = DEFAULT_CACHE_DIR,
    outputDir,
    patchWord,
    sourceArchivePath,
    inputsPath = DEFAULT_INPUTS_PATH,
    inputsOverride,
    commandRunner = runCommand,
    toolchainOverride,
    ninjaPathOverride,
  } = options ?? {};

  const targetConfig = getTargetConfigFromTarget(target);
  if (!outputDir) {
    throw new Error("outputDir is required to build GEOS from source");
  }
  const resolvedOut = path.resolve(outputDir);
  _assertEmptyOrAbsentOutputDir(resolvedOut);

  const { inputs, archivePath } = _resolveAndVerifyGeosTarball({
    cacheDir,
    sourceArchivePath,
    inputsPath,
    inputsOverride,
  });

  const start = performance.now();
  const deploymentTarget = inputs.deploymentTarget ?? "15.0";
  const toolchain = toolchainOverride ?? detectToolchain(deploymentTarget);
  const ninjaPath =
    ninjaPathOverride ??
    execFileSync("which", ["ninja"], { encoding: "utf8" }).trim();
  const jobs = Math.max(1, os.cpus().length);

  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  const scratchDir = fs.mkdtempSync(
    path.join(path.dirname(resolvedOut), ".geos-build-"),
  );
  const extractDir = path.join(scratchDir, "src");
  const buildDir = path.join(scratchDir, "build");
  const stagedInstallDir = path.join(scratchDir, "install");
  fs.mkdirSync(extractDir, { recursive: true });
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(stagedInstallDir, { recursive: true });

  try {
    await commandRunner("tar", ["-xzf", archivePath, "-C", extractDir], {
      logPrefix: "tar geos",
    });
    const extractedEntries = fs
      .readdirSync(extractDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory());
    const sourceDir =
      extractedEntries.length === 1
        ? path.join(extractDir, extractedEntries[0].name)
        : extractDir;
    _applyOptionalGeosPatchWord(sourceDir, patchWord);

    const env = makeBuildEnvFromHost(stagedInstallDir, deploymentTarget);
    const prefixMapCmakePath = writePrefixMapCmakeFile(scratchDir);
    const cmakeArgs = makeGeosCmakeArgs({
      sourceDir,
      buildDir,
      targetConfig,
      toolchain,
      installPrefix: stagedInstallDir,
      ninjaPath,
      workDir: scratchDir,
      prefixMapCmakePath,
    });

    await commandRunner("cmake", cmakeArgs, {
      env,
      logPrefix: "cmake configure geos",
    });
    await commandRunner(
      "cmake",
      ["--build", buildDir, "--parallel", String(jobs)],
      { env, logPrefix: "cmake build geos" },
    );
    await commandRunner("cmake", ["--install", buildDir], {
      env,
      logPrefix: "cmake install geos",
    });

    const stagedLibDir = path.join(stagedInstallDir, "lib");
    const stagedGeosCPath = path.join(stagedLibDir, "libgeos_c.a");
    const stagedGeosCppPath = path.join(stagedLibDir, "libgeos.a");
    if (!fs.existsSync(stagedGeosCPath) || !fs.existsSync(stagedGeosCppPath)) {
      throw new Error(
        `GEOS build did not produce expected static archives in ${stagedLibDir}`,
      );
    }
    assertValidGeosArchivePair({
      effectiveGeosCPath: stagedGeosCPath,
      effectiveGeosCppPath: stagedGeosCppPath,
      expectedArch: targetConfig.lipoArch,
      target,
    });

    const geosDigest = getGeosDigestFromPath(stagedLibDir);
    const geosVersion = extractGeosCapiVersionFromArchive(stagedGeosCPath);

    if (fs.existsSync(resolvedOut)) {
      if (fs.readdirSync(resolvedOut).length > 0) {
        throw new Error(
          `outputDir became non-empty before publish: ${resolvedOut}`,
        );
      }
      fs.rmdirSync(resolvedOut);
    }
    fs.renameSync(stagedInstallDir, resolvedOut);

    const libDir = path.join(resolvedOut, "lib");
    return {
      installDir: resolvedOut,
      libDir,
      geosCPath: path.join(libDir, "libgeos_c.a"),
      geosCppPath: path.join(libDir, "libgeos.a"),
      geosDigest,
      geosVersion,
      buildMs: roundMs(performance.now() - start),
    };
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
}

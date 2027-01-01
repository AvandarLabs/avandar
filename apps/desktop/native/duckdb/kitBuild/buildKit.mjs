/**
 * Top-level `buildKit` orchestration for cached and fresh native DuckDB builds.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { buildNativeKit } from "../buildNativeKit.mjs";
import { getRecipeSha256 } from "../recipeHelpers.mjs";
import {
  detectToolchain,
  extractGeosCapiVersionFromArchive,
  getTargetConfigFromTarget,
  inspectDefinedSymbols,
  inspectMachOArchs,
  sha256Buffer,
  sha256File,
} from "../toolchainHelpers.mjs";
import {
  acquireKeyLock,
  releaseKeyLock,
  removeMatchingSubdirs,
} from "./cacheLock.mjs";
import {
  DEFAULT_CACHE_DIR,
  DEFAULT_EXTENSIONS_CMAKE_PATH,
  DEFAULT_INPUTS_PATH,
  LOCK_POLL_MS,
  MODULE_DIR,
  STALE_OWNERLESS_LOCK_MS,
} from "./constants.mjs";
import {
  getVerifiedSourceRef,
  makeArtifactDigest,
  makeInputDigest,
  makeKitManifest,
  normalizeBuildOptions,
} from "./kitDigest.mjs";
import { validateKit } from "./kitValidation.mjs";
import {
  acquireAndVerifySources,
  downloadArchiveDefault,
} from "./sourceAcquisition.mjs";

function _readAndValidateCachedKit(finalKitDir, finalKitJsonPath, options) {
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
  return validateKit(cachedKit, options);
}

function _prepareBuildContext(options) {
  const {
    target,
    cacheDir = DEFAULT_CACHE_DIR,
    inputsPath = DEFAULT_INPUTS_PATH,
    extensionsCmakePath = DEFAULT_EXTENSIONS_CMAKE_PATH,
    recipeModuleDir = MODULE_DIR,
    recipeSha256Override,
    targetConfigOverride,
    inputsOverride,
    toolchainOverride,
    buildRunner = buildNativeKit,
    inspectArchs = inspectMachOArchs,
    inspectSymbols = inspectDefinedSymbols,
    inspectGeosCapi = extractGeosCapiVersionFromArchive,
  } = options ?? {};

  const targetConfig =
    targetConfigOverride ?? getTargetConfigFromTarget(target);
  const resolvedCacheDir = path.resolve(cacheDir);
  const inputs =
    inputsOverride ?? JSON.parse(fs.readFileSync(inputsPath, "utf8"));
  const buildOptions = normalizeBuildOptions(inputs.buildOptions);
  const duckdbCommit = getVerifiedSourceRef(inputs, "duckdb", "duckdbCommit");
  const spatialCommit = getVerifiedSourceRef(
    inputs,
    "duckdb-spatial",
    "spatialCommit",
  );

  if (!fs.existsSync(extensionsCmakePath) && buildRunner === buildNativeKit) {
    throw new Error(
      `Missing required extensions CMake configuration file: ${extensionsCmakePath}`,
    );
  }

  const deploymentTarget = inputs.deploymentTarget ?? "15.0";
  const toolchain = toolchainOverride ?? detectToolchain(deploymentTarget);
  const extensionsCmakeSha256 = fs.existsSync(extensionsCmakePath)
    ? sha256File(extensionsCmakePath)
    : sha256Buffer(Buffer.from("", "utf8"));
  const recipeSha256 =
    recipeSha256Override ?? getRecipeSha256(inputs, recipeModuleDir);

  const inputDigest = makeInputDigest({
    target,
    targetConfig,
    deploymentTarget,
    toolchain,
    extensionsCmakeSha256,
    recipeSha256,
    inputs,
    buildOptions,
    recipeModuleDir,
  });

  const versionDir = path.join(resolvedCacheDir, target, inputs.duckdbVersion);
  const finalKitDir = path.join(versionDir, inputDigest);
  const finalKitJsonPath = path.join(finalKitDir, "kit.json");
  const sharedValidateOptions = {
    expectedTarget: target,
    expectedInputDigest: inputDigest,
    expectedKitDir: finalKitDir,
    expectedInputs: inputs,
    expectedDeploymentTarget: deploymentTarget,
    expectedSdk: {
      deploymentTarget: toolchain.deploymentTarget,
      macosSdkVersion: toolchain.macosSdkVersion,
      compilerVersion: toolchain.compilerVersion,
    },
    inspectArchs,
    inspectSymbols,
    inspectGeosCapi,
  };

  return {
    target,
    targetConfig,
    resolvedCacheDir,
    inputs,
    buildOptions,
    duckdbCommit,
    spatialCommit,
    extensionsCmakePath,
    toolchain,
    inputDigest,
    versionDir,
    finalKitDir,
    finalKitJsonPath,
    sharedValidateOptions,
    buildRunner,
  };
}

function _publishStagedKit(params) {
  const {
    context,
    stagingDir,
    workDir,
    keepWorkDir,
    buildOutput,
    buildMetadata,
  } = params;
  const artifactDigest = makeArtifactDigest(stagingDir);
  const baseManifestOptions = {
    version: context.inputs.duckdbVersion,
    target: context.target,
    inputDigest: context.inputDigest,
    artifactDigest,
    sourceRoot: stagingDir,
    extensions: buildOutput.extensions,
    licenses: buildOutput.licenses,
    toolchain: context.toolchain,
    build: buildMetadata,
  };

  const stagedManifest = makeKitManifest({
    ...baseManifestOptions,
    kitRoot: stagingDir,
  });
  fs.writeFileSync(
    path.join(stagingDir, "kit.json"),
    `${JSON.stringify(stagedManifest, null, 2)}\n`,
    "utf8",
  );
  validateKit(stagedManifest, {
    ...context.sharedValidateOptions,
    expectedKitDir: stagingDir,
  });

  if (!keepWorkDir && fs.existsSync(workDir)) {
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  const finalManifest = makeKitManifest({
    ...baseManifestOptions,
    kitRoot: context.finalKitDir,
  });
  fs.writeFileSync(
    path.join(stagingDir, "kit.json"),
    `${JSON.stringify(finalManifest, null, 2)}\n`,
    "utf8",
  );

  try {
    fs.renameSync(stagingDir, context.finalKitDir);
  } catch (renameError) {
    if (
      (renameError?.code === "EEXIST" || renameError?.code === "ENOTEMPTY") &&
      fs.existsSync(context.finalKitJsonPath)
    ) {
      return _readAndValidateCachedKit(
        context.finalKitDir,
        context.finalKitJsonPath,
        context.sharedValidateOptions,
      );
    }
    throw renameError;
  }

  return _readAndValidateCachedKit(
    context.finalKitDir,
    context.finalKitJsonPath,
    context.sharedValidateOptions,
  );
}

async function _buildAndPublishLocked(context, options) {
  const {
    offline = false,
    keepWorkDir = false,
    downloadArchive = downloadArchiveDefault,
  } = options ?? {};

  if (fs.existsSync(context.finalKitDir)) {
    return _readAndValidateCachedKit(
      context.finalKitDir,
      context.finalKitJsonPath,
      context.sharedValidateOptions,
    );
  }

  const digestPrefix = context.inputDigest.slice(0, 12);
  const workParentDir = path.join(
    context.resolvedCacheDir,
    "work",
    context.target,
    context.inputs.duckdbVersion,
  );
  if (!keepWorkDir) {
    removeMatchingSubdirs(context.versionDir, `.staging-${digestPrefix}-`);
    removeMatchingSubdirs(workParentDir, `work-${digestPrefix}-`);
  }

  const verifiedSources = await acquireAndVerifySources({
    inputs: context.inputs,
    cacheDir: context.resolvedCacheDir,
    offline,
    downloadArchive,
  });

  const nonce = crypto.randomBytes(6).toString("hex");
  const stagingDir = path.join(
    context.versionDir,
    `.staging-${digestPrefix}-${process.pid}-${nonce}`,
  );
  const workDir = path.join(
    workParentDir,
    `work-${digestPrefix}-${process.pid}-${nonce}`,
  );
  fs.mkdirSync(stagingDir, { recursive: true });

  try {
    const buildStart = performance.now();
    const buildOutput = await context.buildRunner({
      target: context.target,
      targetConfig: context.targetConfig,
      toolchain: context.toolchain,
      sources: verifiedSources,
      extensionsCmakePath: context.extensionsCmakePath,
      workDir,
      stagingDir,
      inputDigest: context.inputDigest,
      inputs: context.inputs,
      buildOptions: context.buildOptions,
      duckdbCommit: context.duckdbCommit,
      spatialCommit: context.spatialCommit,
    });
    const buildMetadata = {
      durationMs: Math.round(performance.now() - buildStart),
      jobs: Math.max(1, os.cpus().length),
      loadAverage: Number(os.loadavg()[0].toFixed(2)),
    };

    return _publishStagedKit({
      context,
      stagingDir,
      workDir,
      keepWorkDir,
      buildOutput,
      buildMetadata,
    });
  } finally {
    if (fs.existsSync(stagingDir)) {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
    if (!keepWorkDir && fs.existsSync(workDir)) {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }
}

/**
 * Builds or returns a cached, verified native DuckDB and spatial kit for
 * `options.target`. Resolves to the validated `kit.json` manifest object.
 *
 * Use it from CLI builds, verification runs, and GEOS relink workflows to
 * obtain a target kit without rebuilding when inputs are unchanged.
 */
export async function buildKit(options) {
  const {
    cacheOnly = false,
    lockPollMs = LOCK_POLL_MS,
    staleLockMs = STALE_OWNERLESS_LOCK_MS,
  } = options ?? {};

  const context = _prepareBuildContext(options);
  if (fs.existsSync(context.finalKitDir)) {
    return _readAndValidateCachedKit(
      context.finalKitDir,
      context.finalKitJsonPath,
      context.sharedValidateOptions,
    );
  }
  if (cacheOnly) {
    throw new Error(
      `Cached kit not found for ${context.target} (${context.inputDigest})`,
    );
  }

  fs.mkdirSync(context.versionDir, { recursive: true });
  const lockDir = path.join(context.versionDir, `.lock-${context.inputDigest}`);
  const lockToken = crypto.randomBytes(8).toString("hex");
  const ownerFileName = `owner-${process.pid}-${lockToken}.json`;

  await acquireKeyLock({
    versionDir: context.versionDir,
    lockDir,
    digestPrefix: context.inputDigest.slice(0, 12),
    ownerFileName,
    lockToken,
    lockPollMs,
    staleLockMs,
  });

  try {
    return await _buildAndPublishLocked(context, options);
  } finally {
    releaseKeyLock(lockDir, ownerFileName);
  }
}

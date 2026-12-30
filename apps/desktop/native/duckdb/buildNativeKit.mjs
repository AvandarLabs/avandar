import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildDuckdb,
  buildExpat,
  buildGdal,
  buildGeos,
  buildProj,
  buildSqlite3,
  buildZlib,
  extractAllSources,
} from "./buildNativeKit/dependencyBuilds.mjs";
import {
  runBuildTimeSandboxedProbe,
  stageKitArtifacts,
  stageKitLicenses,
} from "./buildNativeKit/stageOutputs.mjs";
import {
  makeBuildEnvFromHost,
  makeCommonCmakeArgs,
  neutralizeBuiltInPrefixPaths,
  writePrefixMapCmakeFile,
} from "./recipeHelpers.mjs";

function _prepareBuildWorkspace(options) {
  const { targetConfig, toolchain, workDir, buildOptions } = options;
  const ninjaPath = execFileSync("which", ["ninja"], {
    encoding: "utf8",
  }).trim();
  const python3Path = execFileSync("which", ["python3"], {
    encoding: "utf8",
  }).trim();
  const jobs = Math.max(1, os.cpus().length);
  const srcRoot = path.join(workDir, "src");
  const buildRoot = path.join(workDir, "build");
  const depsPrefix = path.join(workDir, "deps-prefix");
  fs.mkdirSync(srcRoot, { recursive: true });
  fs.mkdirSync(buildRoot, { recursive: true });
  fs.mkdirSync(depsPrefix, { recursive: true });

  const env = makeBuildEnvFromHost(depsPrefix, toolchain.deploymentTarget);
  const prefixMapCmakePath = writePrefixMapCmakeFile(workDir);
  const commonCmakeArgs = makeCommonCmakeArgs({
    targetConfig,
    toolchain,
    depsPrefix,
    ninjaPath,
    buildOptions,
    workDir,
    prefixMapCmakePath,
  });

  return {
    ninjaPath,
    python3Path,
    jobs,
    srcRoot,
    buildRoot,
    depsPrefix,
    env,
    prefixMapCmakePath,
    commonCmakeArgs,
  };
}

/**
 * Compiles all native dependencies and DuckDB static archives offline, stages
 * headers, PROJ data, and third-party license notices into `stagingDir`, and
 * runs the build-time hardened sandboxed probe. Returns `{ extensions,
 * licenses }`.
 *
 * Called by `buildKit` on a cache miss and hashed by `getRecipeSha256` with
 * its submodules so any change to build flags, patches, or staging invalidates
 * cached kits.
 */
export async function buildNativeKit(options) {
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
    duckdbCommit,
    spatialCommit,
  } = options;

  if (typeof duckdbCommit !== "string" || duckdbCommit.length === 0) {
    throw new Error("buildNativeKit requires a non-empty duckdbCommit");
  }
  if (typeof spatialCommit !== "string" || spatialCommit.length === 0) {
    throw new Error("buildNativeKit requires a non-empty spatialCommit");
  }

  const workspace = _prepareBuildWorkspace(options);
  const extracted = await extractAllSources(sources, workspace.srcRoot);
  neutralizeBuiltInPrefixPaths({
    proj: extracted.proj,
    gdal: extracted.gdal,
  });

  const buildContext = {
    ...workspace,
    target,
    targetConfig,
    toolchain,
    sources,
    extracted,
    spatialPortsDir: path.join(extracted["duckdb-spatial"], "vcpkg_ports"),
    extensionsCmakePath,
    workDir,
    inputs,
    buildOptions,
    duckdbCommit,
    spatialCommit,
  };

  await buildZlib(buildContext);
  await buildExpat(buildContext);
  await buildSqlite3(buildContext);
  await buildGeos(buildContext);
  await buildProj(buildContext);
  await buildGdal(buildContext);
  const duckdbBuildDir = await buildDuckdb(buildContext);

  stageKitArtifacts({
    extracted,
    duckdbBuildDir,
    depsPrefix: workspace.depsPrefix,
    stagingDir,
  });
  const licenses = stageKitLicenses(inputs, extracted, stagingDir);

  await runBuildTimeSandboxedProbe({
    target,
    targetConfig,
    toolchain,
    stagingDir,
    workDir,
    inputs,
  });

  return {
    extensions: [...inputs.extensions].sort(),
    licenses,
  };
}

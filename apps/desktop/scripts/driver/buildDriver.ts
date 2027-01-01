import {
  access,
  readdir,
  readFile,
  realpath,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertNoPasswordSignIn } from "./assertNoPasswordSignIn";
import {
  assertLipoArchsMatchTarget,
  cacheKey,
  collectDriverCacheInputs,
  getMacArchFromTarget,
  verifyExecutableLipoArch,
} from "./driverCacheHelpers";
import {
  copyHostTreeForStage,
  getDriverStagePaths,
  isDirectCliExecution,
  isPathWithinDirectory,
  runCheckedCommand,
} from "./driverFileHelpers";
import {
  makeDriverLockCacheKeyFromHost,
  restoreCachedDriverLock,
  runDeduplicatedFrontendBuild,
  saveCachedDriverLock,
} from "./driverFrontendBuildHelpers";
import {
  DRIVER_CRATE_NAME,
  DRIVER_CRATE_VERSION,
  parseDriverTargetTriple,
  patchCapabilityForDriver,
  patchCargoManifestForDriver,
  patchLibRsForDriver,
  patchTauriConfigForDriver,
} from "./driverStageHelpers";
import { makeDriverServiceEnv } from "./makeDriverServiceEnv";
import { makeStandinProcessEnv } from "./makeStandinProcessEnv";
import { parseBuildDriverCliArgs } from "./parseBuildDriverCliArgs";
import { readConfinedBundleExecutable } from "./releasePlistHelpers";
import type {
  CollectCacheInputsOptions,
  DriverCacheInputs,
} from "./driverCacheHelpers";
import type { DriverStagePaths } from "./driverFileHelpers";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
  StagedTauriConfigResult,
} from "./driverStageHelpers";
import type { DriverServiceOverrides } from "./makeDriverServiceEnv";

export {
  assertLipoArchsMatchTarget,
  cacheKey,
  collectDriverCacheInputs,
  getMacArchFromTarget,
  parseBuildDriverCliArgs,
};
export type {
  CollectCacheInputsOptions,
  DriverBuildFlavor,
  DriverCacheInputs,
  DriverTargetTriple,
};

/** Options controlling a staged desktop driver build. */
export type BuildDriverOptions = {
  flavor?: DriverBuildFlavor;
  forceRebuild?: boolean;
  repoRoot?: string;
  services?: Readonly<DriverServiceOverrides>;
};

type CachedDriverMetadata = {
  cacheKey: string;
  executablePath: string;
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
};

async function _findBuiltAppExecutable(
  options: Readonly<{
    cargoTargetDir: string;
    target: DriverTargetTriple;
  }>,
): Promise<string> {
  const macOsBundleDir = resolve(
    options.cargoTargetDir,
    options.target,
    "debug/bundle/macos",
  );
  const entries = await readdir(macOsBundleDir, { withFileTypes: true });
  const appBundles = entries.filter((entry) => {
    return entry.isDirectory() && entry.name.endsWith(".app");
  });
  const appBundle = appBundles[0];
  if (appBundles.length !== 1 || appBundle === undefined) {
    throw new Error(
      `Expected one staged .app bundle in ${macOsBundleDir}, found ${appBundles.length}`,
    );
  }
  const bundlePath = join(macOsBundleDir, appBundle.name);
  const executablePath = await readConfinedBundleExecutable(bundlePath);
  await access(executablePath);
  return executablePath;
}

async function _applyStagedPatches(
  options: Readonly<{
    paths: Readonly<DriverStagePaths>;
    stagedConfig: Readonly<StagedTauriConfigResult>;
    flavor: DriverBuildFlavor;
  }>,
): Promise<void> {
  const { stageSrcTauriDir } = options.paths;
  const manifestPath = join(stageSrcTauriDir, "Cargo.toml");
  const libRsPath = join(stageSrcTauriDir, "src/lib.rs");
  const tauriConfigPath = join(stageSrcTauriDir, "tauri.conf.json");
  const [manifestToml, libRsSource] = await Promise.all([
    readFile(manifestPath, "utf8"),
    readFile(libRsPath, "utf8"),
  ]);
  await Promise.all([
    writeFile(manifestPath, patchCargoManifestForDriver(manifestToml), "utf8"),
    writeFile(
      libRsPath,
      patchLibRsForDriver({ libRsSource, flavor: options.flavor }),
      "utf8",
    ),
    writeFile(tauriConfigPath, options.stagedConfig.configJson, "utf8"),
  ]);
  const capNames =
    options.stagedConfig.capabilityNames.length > 0
      ? options.stagedConfig.capabilityNames
      : ["main"];
  const capDir = join(stageSrcTauriDir, "capabilities");
  await Promise.all(
    capNames.map(async (capabilityName) => {
      const capPath = join(capDir, `${capabilityName}.json`);
      const rawCap = await readFile(capPath, "utf8");
      await writeFile(capPath, patchCapabilityForDriver(rawCap), "utf8");
    }),
  );
}

type CompileStagedDriverBundleOptions = {
  paths: Readonly<DriverStagePaths>;
  stagedConfig: Readonly<StagedTauriConfigResult>;
  standinEnv: NodeJS.ProcessEnv;
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
};

async function _runTauriDebugBuild(
  options: Readonly<CompileStagedDriverBundleOptions>,
): Promise<void> {
  await runCheckedCommand({
    command: resolve(options.paths.desktopDir, "node_modules/.bin/tauri"),
    args: [
      "build",
      "--debug",
      "--target",
      options.target,
      "--bundles",
      "app",
      "--no-sign",
    ],
    cwd: options.paths.stageProjectDir,
    env: {
      ...options.standinEnv,
      CARGO_TARGET_DIR: options.paths.cargoTargetDir,
    },
  });
}

async function _compileStagedDriverBundle(
  options: Readonly<CompileStagedDriverBundleOptions>,
): Promise<string> {
  await copyHostTreeForStage({
    hostSrcTauriDir: options.paths.hostSrcTauriDir,
    stageSrcTauriDir: options.paths.stageSrcTauriDir,
  });
  await _applyStagedPatches({
    paths: options.paths,
    stagedConfig: options.stagedConfig,
    flavor: options.flavor,
  });
  const lockOpts = {
    stageRootDir: options.paths.stageRootDir,
    lockKey: await makeDriverLockCacheKeyFromHost({
      hostSrcTauriDir: options.paths.hostSrcTauriDir,
      driverCrateName: DRIVER_CRATE_NAME,
      driverCrateVersion: DRIVER_CRATE_VERSION,
    }),
    stageLockPath: join(options.paths.stageSrcTauriDir, "Cargo.lock"),
  };
  await restoreCachedDriverLock(lockOpts);
  await _runTauriDebugBuild(options);
  await saveCachedDriverLock(lockOpts);
  const executablePath = await _findBuiltAppExecutable({
    cargoTargetDir: options.paths.cargoTargetDir,
    target: options.target,
  });
  await verifyExecutableLipoArch({ target: options.target, executablePath });
  await assertNoPasswordSignIn({
    executablePath,
    // The native build writes here what it made of all permission files, also
    // of those that belong to a plugin.
    permissionsDir: join(options.paths.stageSrcTauriDir, "gen/schemas"),
  });
  return executablePath;
}

type PrepareFrontendAndCacheKeyOptions = {
  paths: Readonly<DriverStagePaths>;
  repoRoot: string;
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  serviceEnv: Readonly<Record<string, string>>;
  standinEnv: NodeJS.ProcessEnv;
  forceRebuild?: boolean;
};

async function _prepareFrontendAndCacheKey(
  options: Readonly<PrepareFrontendAndCacheKeyOptions>,
): Promise<{ stagedConfig: StagedTauriConfigResult; expectedKey: string }> {
  const hostConfigJson = await readFile(
    join(options.paths.hostSrcTauriDir, "tauri.conf.json"),
    "utf8",
  );
  const stagedConfig = patchTauriConfigForDriver({
    hostConfigJson,
    hostSrcTauriDir: options.paths.hostSrcTauriDir,
    stagedSrcTauriDir: options.paths.stageSrcTauriDir,
    flavor: options.flavor,
  });
  if (stagedConfig.beforeBuildCommand.length > 0) {
    await runDeduplicatedFrontendBuild({
      command: stagedConfig.beforeBuildCommand,
      cwd: stagedConfig.beforeBuildCwd,
      env: options.standinEnv,
      frontendDistDir: stagedConfig.resolvedFrontendDist,
      forceRebuild: options.forceRebuild,
    });
  }
  await assertNoPasswordSignIn({
    frontendDistDir: stagedConfig.resolvedFrontendDist,
    permissionsDir: join(options.paths.hostSrcTauriDir, "capabilities"),
  });
  const cacheInputs = await collectDriverCacheInputs({
    repoRoot: options.repoRoot,
    target: options.target,
    flavor: options.flavor,
    frontendDistDir: stagedConfig.resolvedFrontendDist,
    stageSrcTauriDir: options.paths.stageSrcTauriDir,
    serviceEnv: options.serviceEnv,
  });
  return { stagedConfig, expectedKey: cacheKey(cacheInputs) };
}

/** Options for validating a cached driver executable before reuse. */
export type ReadCachedExecutableOptions = {
  cacheMetaPath: string;
  cargoTargetDir: string;
  expectedKey: string;
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
};

/** Returns a cached executable only when confined, fresh, and arch-valid. */
export async function readCachedExecutableIfValid(
  options: Readonly<ReadCachedExecutableOptions>,
): Promise<string | undefined> {
  try {
    const raw = await readFile(options.cacheMetaPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<CachedDriverMetadata>;
    if (
      parsed.cacheKey !== options.expectedKey ||
      parsed.target !== options.target ||
      parsed.flavor !== options.flavor ||
      typeof parsed.executablePath !== "string" ||
      parsed.executablePath.length === 0 ||
      !isPathWithinDirectory({
        parentDir: options.cargoTargetDir,
        candidatePath: parsed.executablePath,
      })
    ) {
      return undefined;
    }
    await access(parsed.executablePath);
    const [realTargetDir, realExecutable] = await Promise.all([
      realpath(options.cargoTargetDir),
      realpath(parsed.executablePath),
    ]);
    if (
      !isPathWithinDirectory({
        parentDir: realTargetDir,
        candidatePath: realExecutable,
      })
    ) {
      return undefined;
    }
    await verifyExecutableLipoArch({
      target: options.target,
      executablePath: parsed.executablePath,
    });
    return parsed.executablePath;
  } catch {
    return undefined;
  }
}

async function _compileAndCacheDriver(
  options: Readonly<{
    build: Readonly<CompileStagedDriverBundleOptions>;
    expectedKey: string;
  }>,
): Promise<string> {
  const { paths, target, flavor } = options.build;
  const executablePath = await _compileStagedDriverBundle(options.build);
  await writeFile(
    paths.cacheMetaPath,
    `${JSON.stringify({ cacheKey: options.expectedKey, executablePath, target, flavor }, undefined, 2)}\n`,
    "utf8",
  );
  return executablePath;
}

/**
 * Stages the real desktop host crate in a gitignored directory, injects only
 * the embedded WebDriver plugin and test ACL into the staged copy, builds a
 * debug `.app` with packaged frontend assets and no dev server, verifies the
 * binary architecture with `lipo -archs`, and returns the executable path.
 * The web bundle and the native build receive the same service values: loopback
 * `services` where given, unreachable stand-ins otherwise. A build with a
 * password form or a password operation fails.
 *
 * Used by the `driver:build` CLI and desktop WebdriverIO launch runners so the
 * checked-in `apps/desktop/src-tauri` release tree stays unmodified.
 */
export async function buildDriver(
  target: string,
  options: Readonly<BuildDriverOptions> = {},
): Promise<string> {
  const typedTarget = parseDriverTargetTriple(target);
  const flavor = options.flavor ?? "driver";
  const serviceEnv = makeDriverServiceEnv(options.services);
  const repoRoot =
    options.repoRoot ??
    resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
  const paths = getDriverStagePaths({ repoRoot, target: typedTarget, flavor });
  const standinEnv = makeStandinProcessEnv(serviceEnv);
  const context = { paths, target: typedTarget, flavor, standinEnv };
  const { stagedConfig, expectedKey } = await _prepareFrontendAndCacheKey({
    ...context,
    serviceEnv,
    repoRoot,
    forceRebuild: options.forceRebuild,
  });
  const cachedExecutable =
    options.forceRebuild === true
      ? undefined
      : await readCachedExecutableIfValid({
          cacheMetaPath: paths.cacheMetaPath,
          cargoTargetDir: paths.cargoTargetDir,
          expectedKey,
          target: typedTarget,
          flavor,
        });
  if (cachedExecutable !== undefined) {
    return cachedExecutable;
  }
  return _compileAndCacheDriver({
    build: { ...context, stagedConfig },
    expectedKey,
  });
}

if (isDirectCliExecution(import.meta.url)) {
  Promise.resolve()
    .then(async () => {
      const parsed = parseBuildDriverCliArgs(process.argv.slice(2));
      process.stdout.write(`${await buildDriver(parsed.target, parsed)}\n`);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`);
      process.exitCode = 1;
    });
}

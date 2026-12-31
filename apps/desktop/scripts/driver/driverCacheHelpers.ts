/*
 * Cache keying and macOS architecture validation helpers for staged desktop
 * driver builds.
 */

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  getDriverStagePaths,
  hashDirectoryTree,
  hashFileContents,
} from "./driverFileHelpers";
import {
  patchCapabilityForDriver,
  patchCargoManifestForDriver,
  patchLibRsForDriver,
  patchTauriConfigForDriver,
  parseDriverTargetTriple,
} from "./driverStageHelpers";
import { DRIVER_FRONTEND_STANDIN_ENV } from "./makeStandinProcessEnv";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";

/** Inputs hashed to isolate and invalidate cached desktop driver builds. */
export type DriverCacheInputs = {
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  toolchainVersion: string;
  cargoLockHash: string;
  pnpmLockHash: string;
  tauriConfigHash: string;
  versionInputHash: string;
  stagingOverlayHash: string;
  sourceTreeHash: string;
  frontendDistHash: string;
  serviceEnvHash: string;
};

/** Options for hashing host sources, locks, config, and toolchain state. */
export type CollectCacheInputsOptions = {
  repoRoot: string;
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  frontendDistDir: string;
  stageSrcTauriDir?: string;
  /** Folder of the scripts that build a driver. Tests use their own. */
  buildScriptsDir?: string;
  toolchainVersion?: string;
  serviceEnv?: Readonly<Record<string, string>>;
};

const TARGET_MAC_ARCH: Readonly<
  Record<DriverTargetTriple, "arm64" | "x86_64">
> = {
  "aarch64-apple-darwin": "arm64",
  "x86_64-apple-darwin": "x86_64",
};

const DRIVER_CACHE_SCHEMA_VERSION = "driver-cache-v1";

/**
 * Scripts that decide what a driver build is, and which one is refused. A build
 * from before a change of the password check must not pass as checked.
 */
const BUILD_SCRIPT_NAMES = [
  "buildDriver.ts",
  "assertNoPasswordSignIn.ts",
  "passwordSignInPatterns.ts",
] as const;

const execFileAsync = promisify(execFile);

async function _readRustToolchainVersion(): Promise<string> {
  const { stdout } = await execFileAsync("rustc", ["--version"]);
  const trimmed = stdout.trim();
  if (trimmed.length === 0) {
    throw new Error("Unable to determine rustc --version for driver cache key");
  }
  return trimmed;
}

/** Returns the expected macOS `lipo` architecture for a Rust target triple. */
export function getMacArchFromTarget(target: string): "arm64" | "x86_64" {
  return TARGET_MAC_ARCH[parseDriverTargetTriple(target)];
}

/** Verifies that `lipo -archs` output strictly matches the requested target. */
export function assertLipoArchsMatchTarget(
  options: Readonly<{
    target: string;
    lipoOutput: string;
    executablePath: string;
  }>,
): void {
  const expectedArch = getMacArchFromTarget(options.target);
  const actualArchs = options.lipoOutput
    .trim()
    .split(/\s+/)
    .filter((token) => {
      return token.length > 0;
    });
  if (actualArchs.length !== 1 || actualArchs[0] !== expectedArch) {
    throw new Error(
      `Architecture mismatch for ${options.executablePath}: target ${options.target} requires ${expectedArch}, got "${actualArchs.join(" ") || "empty"}"`,
    );
  }
}

/** Runs `lipo -archs` on a built binary and validates its CPU architecture. */
export async function verifyExecutableLipoArch(
  options: Readonly<{
    target: DriverTargetTriple;
    executablePath: string;
  }>,
): Promise<void> {
  const { stdout } = await execFileAsync("lipo", [
    "-archs",
    options.executablePath,
  ]);
  assertLipoArchsMatchTarget({
    target: options.target,
    lipoOutput: stdout,
    executablePath: options.executablePath,
  });
}

async function _hashVersionInput(
  options: Readonly<{ hostSrcTauriDir: string; hostConfigJson: string }>,
): Promise<string> {
  const parsed = JSON.parse(options.hostConfigJson) as { version?: unknown };
  return typeof parsed.version === "string" && parsed.version.endsWith(".json")
    ? hashFileContents(resolve(options.hostSrcTauriDir, parsed.version))
    : createHash("sha256").update("inline-version").digest("hex");
}

async function _readPatchedCapabilities(
  options: Readonly<{
    hostSrcTauriDir: string;
    capabilityNames: readonly string[];
  }>,
): Promise<Array<readonly [string, string]>> {
  const capNames =
    options.capabilityNames.length > 0 ? options.capabilityNames : ["main"];
  return Promise.all(
    capNames.map(async (name) => {
      const rawCap = await readFile(
        join(options.hostSrcTauriDir, "capabilities", `${name}.json`),
        "utf8",
      );
      return [name, patchCapabilityForDriver(rawCap)] as const;
    }),
  );
}

/** Hashes the effective staged driver patches and the build scripts. */
export async function makeStagingOverlayHash(
  options: Readonly<{
    hostSrcTauriDir: string;
    stageSrcTauriDir: string;
    flavor: DriverBuildFlavor;
    buildScriptsDir?: string;
  }>,
): Promise<string> {
  const buildScriptsDir =
    options.buildScriptsDir ?? fileURLToPath(new URL(".", import.meta.url));
  const [manifestToml, libRsSource, hostConfigJson, buildScriptHashes] =
    await Promise.all([
      readFile(join(options.hostSrcTauriDir, "Cargo.toml"), "utf8"),
      readFile(join(options.hostSrcTauriDir, "src/lib.rs"), "utf8"),
      readFile(join(options.hostSrcTauriDir, "tauri.conf.json"), "utf8"),
      Promise.all(
        BUILD_SCRIPT_NAMES.map((name) => {
          return hashFileContents(join(buildScriptsDir, name));
        }),
      ),
    ]);
  const stagedConfig = patchTauriConfigForDriver({
    hostConfigJson,
    hostSrcTauriDir: options.hostSrcTauriDir,
    stagedSrcTauriDir: options.stageSrcTauriDir,
    flavor: options.flavor,
  });
  const patchedCapabilities = await _readPatchedCapabilities({
    hostSrcTauriDir: options.hostSrcTauriDir,
    capabilityNames: stagedConfig.capabilityNames,
  });
  const payload = JSON.stringify({
    patchedCargoToml: patchCargoManifestForDriver(manifestToml),
    patchedLibRs: patchLibRsForDriver({ libRsSource, flavor: options.flavor }),
    patchedConfigJson: stagedConfig.configJson,
    patchedCapabilities,
    buildScriptHashes,
  });
  return createHash("sha256").update(payload).digest("hex");
}

/** Computes a deterministic cache key from sources, locks, config, and CPU. */
export function cacheKey(inputs: Readonly<DriverCacheInputs>): string {
  const canonicalPayload = JSON.stringify({
    schema: DRIVER_CACHE_SCHEMA_VERSION,
    target: inputs.target,
    flavor: inputs.flavor,
    toolchainVersion: inputs.toolchainVersion,
    cargoLockHash: inputs.cargoLockHash,
    pnpmLockHash: inputs.pnpmLockHash,
    tauriConfigHash: inputs.tauriConfigHash,
    versionInputHash: inputs.versionInputHash,
    stagingOverlayHash: inputs.stagingOverlayHash,
    sourceTreeHash: inputs.sourceTreeHash,
    frontendDistHash: inputs.frontendDistHash,
    serviceEnvHash: inputs.serviceEnvHash,
  });
  const digest = createHash("sha256").update(canonicalPayload).digest("hex");
  return `${inputs.target}-${inputs.flavor}-${digest.slice(0, 24)}`;
}

function _getStageSrcTauriDir(
  options: Readonly<CollectCacheInputsOptions>,
): string {
  return (
    options.stageSrcTauriDir ??
    getDriverStagePaths({
      repoRoot: options.repoRoot,
      target: options.target,
      flavor: options.flavor,
    }).stageSrcTauriDir
  );
}

async function _collectToolchainAndFileDigests(
  options: Readonly<{
    collect: Readonly<CollectCacheInputsOptions>;
    hostSrcTauriDir: string;
  }>,
): Promise<
  Pick<
    DriverCacheInputs,
    "toolchainVersion" | "cargoLockHash" | "pnpmLockHash" | "tauriConfigHash"
  >
> {
  const { collect, hostSrcTauriDir } = options;
  const [toolchainVersion, cargoLockHash, pnpmLockHash, tauriConfigHash] =
    await Promise.all([
      collect.toolchainVersion !== undefined
        ? Promise.resolve(collect.toolchainVersion)
        : _readRustToolchainVersion(),
      hashFileContents(join(hostSrcTauriDir, "Cargo.lock")),
      hashFileContents(resolve(collect.repoRoot, "pnpm-lock.yaml")),
      hashFileContents(join(hostSrcTauriDir, "tauri.conf.json")),
    ]);
  return { toolchainVersion, cargoLockHash, pnpmLockHash, tauriConfigHash };
}

async function _hashSourceAndFrontendTrees(
  options: Readonly<{ hostSrcTauriDir: string; frontendDistDir: string }>,
): Promise<Pick<DriverCacheInputs, "sourceTreeHash" | "frontendDistHash">> {
  const [sourceTreeHash, frontendDistHash] = await Promise.all([
    hashDirectoryTree({
      rootDir: options.hostSrcTauriDir,
      excludeNames: ["target", "gen", "Cargo.lock", "tauri.conf.json"],
    }),
    hashDirectoryTree({
      rootDir: options.frontendDistDir,
      excludeNames: [],
    }),
  ]);
  return { sourceTreeHash, frontendDistHash };
}

function _hashServiceEnv(serviceEnv: Readonly<Record<string, string>>): string {
  const sortedEntries = Object.entries(serviceEnv).sort(([left], [right]) => {
    return left.localeCompare(right);
  });
  return createHash("sha256")
    .update(JSON.stringify(sortedEntries))
    .digest("hex");
}

/**
 * Collects the file, toolchain and service digests used to compute `cacheKey`.
 */
export async function collectDriverCacheInputs(
  options: Readonly<CollectCacheInputsOptions>,
): Promise<DriverCacheInputs> {
  const hostSrcTauriDir = resolve(options.repoRoot, "apps/desktop/src-tauri");
  const stageSrcTauriDir = _getStageSrcTauriDir(options);
  const hostConfigJson = await readFile(
    join(hostSrcTauriDir, "tauri.conf.json"),
    "utf8",
  );
  const [fileDigests, versionInputHash, stagingOverlayHash, treeDigests] =
    await Promise.all([
      _collectToolchainAndFileDigests({ collect: options, hostSrcTauriDir }),
      _hashVersionInput({ hostSrcTauriDir, hostConfigJson }),
      makeStagingOverlayHash({
        hostSrcTauriDir,
        stageSrcTauriDir,
        flavor: options.flavor,
        buildScriptsDir: options.buildScriptsDir,
      }),
      _hashSourceAndFrontendTrees({
        hostSrcTauriDir,
        frontendDistDir: options.frontendDistDir,
      }),
    ]);
  return {
    target: options.target,
    flavor: options.flavor,
    ...fileDigests,
    versionInputHash,
    stagingOverlayHash,
    ...treeDigests,
    serviceEnvHash: _hashServiceEnv(
      options.serviceEnv ?? DRIVER_FRONTEND_STANDIN_ENV,
    ),
  };
}

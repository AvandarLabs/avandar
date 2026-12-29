/*
 * Cache keying, macOS architecture validation, and CLI argument parsing
 * helpers for staged desktop driver builds.
 */

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { hashDirectoryTree, hashFileContents } from "./driverFileHelpers";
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
  sourceTreeHash: string;
  frontendDistHash: string;
};

/** Options for hashing host sources, locks, config, and toolchain state. */
export type CollectCacheInputsOptions = {
  repoRoot: string;
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  frontendDistDir: string;
  toolchainVersion?: string;
};

type CliParseState = {
  target: string | undefined;
  flavor: string;
  forceRebuild: boolean;
  skipNext: boolean;
};

const TARGET_MAC_ARCH: Readonly<
  Record<DriverTargetTriple, "arm64" | "x86_64">
> = {
  "aarch64-apple-darwin": "arm64",
  "x86_64-apple-darwin": "x86_64",
};

const DRIVER_CACHE_SCHEMA_VERSION = "driver-cache-v1";
const execFileAsync = promisify(execFile);

function _isDriverTargetTriple(value: string): value is DriverTargetTriple {
  return value === "aarch64-apple-darwin" || value === "x86_64-apple-darwin";
}

function _isDriverBuildFlavor(value: string): value is DriverBuildFlavor {
  return value === "driver" || value === "driver-crash";
}

async function _readRustToolchainVersion(): Promise<string> {
  const { stdout } = await execFileAsync("rustc", ["--version"]);
  const trimmed = stdout.trim();
  if (trimmed.length === 0) {
    throw new Error("Unable to determine rustc --version for driver cache key");
  }
  return trimmed;
}

function _applyCliToken(
  options: Readonly<{
    state: CliParseState;
    tokens: readonly string[];
    token: string;
    index: number;
  }>,
): void {
  const { state, tokens, token, index } = options;
  if (state.skipNext) {
    state.skipNext = false;
    return;
  }
  if (token === "--") {
    return;
  }
  if (token === "--no-cache") {
    state.forceRebuild = true;
    return;
  }
  if (token === "--target") {
    state.target = tokens[index + 1];
    state.skipNext = true;
    return;
  }
  if (token.startsWith("--target=")) {
    state.target = token.slice("--target=".length);
    return;
  }
  if (token === "--flavor") {
    state.flavor = tokens[index + 1] ?? "";
    state.skipNext = true;
    return;
  }
  if (token.startsWith("--flavor=")) {
    state.flavor = token.slice("--flavor=".length);
    return;
  }
  throw new Error(`Unknown driver:build argument: ${token}`);
}

/** Returns the expected macOS `lipo` architecture for a Rust target triple. */
export function getMacArchFromTarget(target: string): "arm64" | "x86_64" {
  if (!_isDriverTargetTriple(target)) {
    throw new Error(
      `Unsupported macOS driver target "${target}". Expected aarch64-apple-darwin or x86_64-apple-darwin`,
    );
  }
  return TARGET_MAC_ARCH[target];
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
    sourceTreeHash: inputs.sourceTreeHash,
    frontendDistHash: inputs.frontendDistHash,
  });
  const digest = createHash("sha256").update(canonicalPayload).digest("hex");
  return `${inputs.target}-${inputs.flavor}-${digest.slice(0, 24)}`;
}

/** Collects host file and toolchain digests used to compute `cacheKey`. */
export async function collectDriverCacheInputs(
  options: Readonly<CollectCacheInputsOptions>,
): Promise<DriverCacheInputs> {
  const hostSrcTauriDir = resolve(options.repoRoot, "apps/desktop/src-tauri");
  const [
    toolchainVersion,
    cargoLockHash,
    pnpmLockHash,
    tauriConfigHash,
    sourceTreeHash,
    frontendDistHash,
  ] = await Promise.all([
    options.toolchainVersion !== undefined
      ? Promise.resolve(options.toolchainVersion)
      : _readRustToolchainVersion(),
    hashFileContents(join(hostSrcTauriDir, "Cargo.lock")),
    hashFileContents(resolve(options.repoRoot, "pnpm-lock.yaml")),
    hashFileContents(join(hostSrcTauriDir, "tauri.conf.json")),
    hashDirectoryTree({
      rootDir: hostSrcTauriDir,
      excludeNames: ["target", "gen", "Cargo.lock", "tauri.conf.json"],
    }),
    hashDirectoryTree({
      rootDir: options.frontendDistDir,
      excludeNames: [],
    }),
  ]);
  return {
    target: options.target,
    flavor: options.flavor,
    toolchainVersion,
    cargoLockHash,
    pnpmLockHash,
    tauriConfigHash,
    sourceTreeHash,
    frontendDistHash,
  };
}

/** Parses CLI arguments accepted by the `driver:build` package script. */
export function parseBuildDriverCliArgs(argv: readonly string[]): {
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  forceRebuild: boolean;
} {
  const tokens = argv.filter((token, index) => {
    return !(token === "--" && index === 0);
  });
  const state: CliParseState = {
    target: undefined,
    flavor: "driver",
    forceRebuild: false,
    skipNext: false,
  };
  tokens.forEach((token, index) => {
    _applyCliToken({ state, tokens, token, index });
  });
  if (state.target === undefined || state.target.length === 0) {
    throw new Error("Missing required --target <triple> argument");
  }
  getMacArchFromTarget(state.target);
  if (!_isDriverBuildFlavor(state.flavor)) {
    throw new Error(
      `Unsupported driver flavor "${state.flavor}". Expected driver or driver-crash`,
    );
  }
  return {
    target: state.target as DriverTargetTriple,
    flavor: state.flavor,
    forceRebuild: state.forceRebuild,
  };
}

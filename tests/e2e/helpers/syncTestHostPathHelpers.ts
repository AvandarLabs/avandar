import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Paths shared by `buildSyncTestHostBinary` and `startSyncHost`. */
export type SyncTestHostPaths = {
  repoRoot: string;
  manifestPath: string;
  targetDir: string;
  binaryPath: string;
};

/**
 * Overrides for exercising `buildSyncTestHostBinary` without running Cargo or
 * checking the local filesystem.
 */
export type BuildSyncTestHostBinaryOptions = {
  repoRoot?: string;
  cargoTargetDir?: string;
  platform?: NodeJS.Platform;
  runCargo?: (
    options: Readonly<{ args: readonly string[]; cwd: string }>,
  ) => void;
  hasBinary?: (binaryPath: string) => boolean;
};

/**
 * Gets the Cargo and binary paths that `buildSyncTestHostBinary` and
 * `startSyncHost` use for the configured target directory.
 */
export function makeSyncTestHostPathsFromConfig(
  config: Readonly<{
    repoRoot?: string;
    cargoTargetDir?: string;
    platform?: NodeJS.Platform;
  }> = {},
): SyncTestHostPaths {
  const repoRoot =
    config.repoRoot ??
    resolve(fileURLToPath(new URL(".", import.meta.url)), "../../..");
  const rawTargetDir = config.cargoTargetDir ?? process.env.CARGO_TARGET_DIR;
  const targetDir =
    rawTargetDir !== undefined && rawTargetDir.trim().length > 0
      ? resolve(repoRoot, rawTargetDir)
      : join(repoRoot, "packages/shared/sync/test-host/target");
  const binaryName =
    (config.platform ?? process.platform) === "win32"
      ? "sync-test-host.exe"
      : "sync-test-host";

  return {
    repoRoot,
    manifestPath: join(repoRoot, "packages/shared/sync/test-host/Cargo.toml"),
    targetDir,
    binaryPath: join(targetDir, "debug", binaryName),
  };
}

/** Makes the Cargo arguments used by `buildSyncTestHostBinary`. */
export function makeCargoBuildArgsFromSyncTestHostPaths(
  paths: Readonly<Pick<SyncTestHostPaths, "manifestPath" | "targetDir">>,
): readonly string[] {
  return [
    "build",
    "--locked",
    "--manifest-path",
    paths.manifestPath,
    "--target-dir",
    paths.targetDir,
    "--bin",
    "sync-test-host",
  ];
}

/**
 * Compiles the local `sync-test-host` binary with `--locked` and returns its
 * path.
 *
 * Call from E2E setup hooks (for example `test.beforeAll`) so specs that spawn
 * `sync-test-host` do not require a manual `cargo build` first.
 */
export function buildSyncTestHostBinary(
  options: Readonly<BuildSyncTestHostBinaryOptions> = {},
): string {
  const paths = makeSyncTestHostPathsFromConfig(options);
  const args = makeCargoBuildArgsFromSyncTestHostPaths(paths);
  if (options.runCargo) {
    options.runCargo({ args, cwd: paths.repoRoot });
  } else {
    execFileSync("cargo", [...args], { cwd: paths.repoRoot, stdio: "inherit" });
  }
  if (!(options.hasBinary ?? existsSync)(paths.binaryPath)) {
    throw new Error(`Missing sync-test-host binary at ${paths.binaryPath}.`);
  }
  return paths.binaryPath;
}

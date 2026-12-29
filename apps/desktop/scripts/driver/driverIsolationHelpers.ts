/*
 * Shared macOS user-home provisioning and environment helpers for isolating
 * Foundation, WebKit, and XDG storage during desktop driver and probe runs.
 */

import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/** Subdirectories created inside an isolated per-run user home directory. */
export const ISOLATED_HOME_SUBDIRS: readonly string[] = [
  "Library/Application Support",
  "Library/Caches",
  "Library/Preferences",
  "Library/WebKit",
  "data",
  "config",
  "cache",
  "tmp",
];

/**
 * Creates an isolated per-run user home directory along with its macOS
 * `Library` and XDG subdirectories before launching a desktop child process.
 *
 * Used by driver run provisioning and release listener probes so child
 * processes never create or mutate files in the host user's real home tree.
 */
export async function provisionIsolatedUserHome(
  userDir: string,
): Promise<void> {
  await mkdir(userDir, { recursive: true });
  await Promise.all(
    ISOLATED_HOME_SUBDIRS.map(async (relativeDir) => {
      await mkdir(join(userDir, relativeDir), { recursive: true });
    }),
  );
}

/**
 * Builds child environment overrides that confine `HOME`, `CFFIXED_USER_HOME`,
 * `TMPDIR`, and XDG paths inside `userDir` for macOS Foundation and WebKit
 * storage isolation, optionally adding `TAURI_DATA_DIR` for driver sessions.
 */
export function makeIsolatedUserHomeEnv(
  options: Readonly<{ userDir: string; includeTauriDataDir?: boolean }>,
): Record<string, string> {
  const { userDir, includeTauriDataDir } = options;
  if (userDir.length === 0) {
    return {};
  }
  return {
    HOME: userDir,
    CFFIXED_USER_HOME: userDir,
    TMPDIR: join(userDir, "tmp"),
    XDG_DATA_HOME: join(userDir, "data"),
    XDG_CONFIG_HOME: join(userDir, "config"),
    XDG_CACHE_HOME: join(userDir, "cache"),
    ...(includeTauriDataDir === true ? { TAURI_DATA_DIR: userDir } : {}),
  };
}

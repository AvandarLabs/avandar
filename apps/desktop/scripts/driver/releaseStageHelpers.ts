/*
 * Host Tauri config inspection and unmodified staging helpers for local
 * desktop release verification.
 */

import { readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { copyHostTreeForStage } from "./driverFileHelpers";
import {
  getBeforeBuildCommandFromConfig,
  getStagedVersionFromHostConfig,
} from "./driverStageHelpers";
import type { DriverTargetTriple } from "./driverStageHelpers";

/** Staged directories and config overrides for a pristine release build. */
export type PristineReleaseStage = {
  hostSrcTauriDir: string;
  stageProjectDir: string;
  stageSrcTauriDir: string;
  releaseTargetDir: string;
  beforeBuildCommand: string;
  beforeBuildCwd: string;
  resolvedFrontendDist: string;
  configOverrideJson: string;
};

function _toHostConfigObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Host tauri.conf.json must be a JSON object");
  }
  return value as Record<string, unknown>;
}

function _getHostBuildObject(
  hostConfig: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const rawBuild = hostConfig.build;
  if (
    typeof rawBuild !== "object" ||
    rawBuild === null ||
    Array.isArray(rawBuild)
  ) {
    return {};
  }
  return rawBuild as Record<string, unknown>;
}

function _getReleaseStagePaths(
  options: Readonly<{ desktopDir: string; target: DriverTargetTriple }>,
): {
  hostSrcTauriDir: string;
  stageProjectDir: string;
  stageSrcTauriDir: string;
  releaseTargetDir: string;
} {
  const stageProjectDir = resolve(
    options.desktopDir,
    "build/release-guard-stage",
    options.target,
  );
  return {
    hostSrcTauriDir: resolve(options.desktopDir, "src-tauri"),
    stageProjectDir,
    stageSrcTauriDir: resolve(stageProjectDir, "src-tauri"),
    releaseTargetDir: resolve(
      options.desktopDir,
      "build/release-guard-target",
      options.target,
    ),
  };
}

function _getFrontendDistFromHostConfig(
  options: Readonly<{
    hostBuild: Readonly<Record<string, unknown>>;
    hostSrcTauriDir: string;
  }>,
): string {
  const frontendDist = options.hostBuild.frontendDist;
  if (typeof frontendDist !== "string" || frontendDist.trim().length === 0) {
    throw new Error(
      "Host tauri.conf.json must define a non-empty build.frontendDist",
    );
  }
  return resolve(options.hostSrcTauriDir, frontendDist);
}

function _makeReleaseConfigOverrideJson(
  options: Readonly<{
    hostVersion: unknown;
    hostSrcTauriDir: string;
    stageSrcTauriDir: string;
    resolvedFrontendDist: string;
  }>,
): string {
  const rebasedVersion =
    typeof options.hostVersion === "string" &&
    options.hostVersion.endsWith(".json")
      ? getStagedVersionFromHostConfig({
          version: options.hostVersion,
          hostSrcTauriDir: options.hostSrcTauriDir,
          stagedSrcTauriDir: options.stageSrcTauriDir,
        })
      : undefined;
  return JSON.stringify({
    ...(rebasedVersion !== undefined ? { version: rebasedVersion } : {}),
    build: {
      frontendDist: relative(
        options.stageSrcTauriDir,
        options.resolvedFrontendDist,
      ),
      beforeBuildCommand: "",
      devUrl: null,
    },
  });
}

/** Reads and resolves the host `tauri.conf.json` `build.frontendDist` path. */
export async function getHostFrontendDistDir(
  hostSrcTauriDir: string,
): Promise<string> {
  const rawConfig = await readFile(
    join(hostSrcTauriDir, "tauri.conf.json"),
    "utf8",
  );
  const hostConfig = _toHostConfigObject(JSON.parse(rawConfig));
  return _getFrontendDistFromHostConfig({
    hostBuild: _getHostBuildObject(hostConfig),
    hostSrcTauriDir,
  });
}

/**
 * Copies `src-tauri` unmodified into a gitignored staging directory and
 * computes the minimal `--config` override so release builds never mutate
 * checked-in host manifests.
 *
 * Used by `buildAndVerifyRelease` before invoking `tauri build` in isolation.
 */
export async function preparePristineReleaseStage(
  options: Readonly<{ desktopDir: string; target: DriverTargetTriple }>,
): Promise<PristineReleaseStage> {
  const paths = _getReleaseStagePaths(options);
  const [rawConfig] = await Promise.all([
    readFile(join(paths.hostSrcTauriDir, "tauri.conf.json"), "utf8"),
    copyHostTreeForStage({
      hostSrcTauriDir: paths.hostSrcTauriDir,
      stageSrcTauriDir: paths.stageSrcTauriDir,
    }),
  ]);
  const hostConfig = _toHostConfigObject(JSON.parse(rawConfig));
  const hostBuild = _getHostBuildObject(hostConfig);
  const resolvedFrontendDist = _getFrontendDistFromHostConfig({
    hostBuild,
    hostSrcTauriDir: paths.hostSrcTauriDir,
  });
  const { beforeBuildCommand, beforeBuildCwd } =
    getBeforeBuildCommandFromConfig({
      rawCommand: hostBuild.beforeBuildCommand,
      hostSrcTauriDir: paths.hostSrcTauriDir,
    });
  return {
    ...paths,
    beforeBuildCommand,
    beforeBuildCwd,
    resolvedFrontendDist,
    configOverrideJson: _makeReleaseConfigOverrideJson({
      hostVersion: hostConfig.version,
      hostSrcTauriDir: paths.hostSrcTauriDir,
      stageSrcTauriDir: paths.stageSrcTauriDir,
      resolvedFrontendDist,
    }),
  };
}

import { execFile } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { getMacArchFromTarget } from "./buildDriver";
import { runCheckedCommand } from "./driverFileHelpers";
import { invalidateFrontendBuildCache } from "./driverFrontendBuildHelpers";
import { makeStandinProcessEnv } from "./makeStandinProcessEnv";
import { probeNoDriverListener } from "./probeNoDriverListener";
import { RELEASE_FRONTEND_STANDIN_ENV } from "./releaseAudit.constants";
import { inspectCargoGraph } from "./releaseGraphHelpers";
import {
  inspectBundleFiles,
  inspectExternalReleaseInputs,
  inspectReleaseEvidence,
} from "./releaseInspectHelpers";
import {
  getConfinedBundleExecutablePath,
  parseAndInspectInfoPlist,
} from "./releasePlistHelpers";
import {
  getHostFrontendDistDir,
  preparePristineReleaseStage,
} from "./releaseStageHelpers";
import type { DriverTargetTriple } from "./driverStageHelpers";
import type { PristineReleaseStage } from "./releaseStageHelpers";

export {
  getHostFrontendDistDir,
  preparePristineReleaseStage,
  RELEASE_FRONTEND_STANDIN_ENV,
};
export { probeNoDriverListener };
export type { PristineReleaseStage };

/** Additional release-source paths verified alongside the `.app` bundle. */
export type VerifyReleaseOptions = {
  capabilitiesDir?: string;
  frontendDistDir?: string;
};

/** Options for building and verifying a pristine local desktop release. */
export type BuildAndVerifyReleaseOptions = {
  target: DriverTargetTriple;
  repoRoot?: string;
  observationMs?: number;
};

const execFileAsync = promisify(execFile);

async function _findSingleReleaseApp(macOsBundleDir: string): Promise<string> {
  const appEntries = (
    await readdir(macOsBundleDir, { withFileTypes: true })
  ).filter((entry) => {
    return entry.isDirectory() && entry.name.endsWith(".app");
  });
  const appEntry = appEntries[0];
  if (appEntries.length !== 1 || appEntry === undefined) {
    throw new Error(
      `Expected one release .app bundle in ${macOsBundleDir}, found ${appEntries.length}`,
    );
  }
  return join(macOsBundleDir, appEntry.name);
}

async function _readLockedCargoGraph(hostSrcTauriDir: string): Promise<string> {
  const { stdout } = await execFileAsync(
    "cargo",
    [
      "metadata",
      "--manifest-path",
      join(hostSrcTauriDir, "Cargo.toml"),
      "--format-version",
      "1",
      "--locked",
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return stdout;
}

async function _buildPristineReleaseBundle(
  options: Readonly<{
    desktopDir: string;
    target: DriverTargetTriple;
  }>,
): Promise<{ bundlePath: string; stage: PristineReleaseStage }> {
  const stage = await preparePristineReleaseStage(options);
  const standinEnv = makeStandinProcessEnv(RELEASE_FRONTEND_STANDIN_ENV);
  if (stage.beforeBuildCommand.length > 0) {
    invalidateFrontendBuildCache(stage.resolvedFrontendDist);
    try {
      await runCheckedCommand({
        command: stage.beforeBuildCommand,
        args: [],
        cwd: stage.beforeBuildCwd,
        env: standinEnv,
        useShell: true,
      });
    } finally {
      invalidateFrontendBuildCache(stage.resolvedFrontendDist);
    }
  }
  await runCheckedCommand({
    command: resolve(options.desktopDir, "node_modules/.bin/tauri"),
    args: [
      "build",
      "--target",
      options.target,
      "--bundles",
      "app",
      "--no-sign",
      "--config",
      stage.configOverrideJson,
    ],
    cwd: stage.stageProjectDir,
    env: {
      ...standinEnv,
      CARGO_TARGET_DIR: stage.releaseTargetDir,
    },
  });
  const bundlePath = await _findSingleReleaseApp(
    resolve(stage.releaseTargetDir, options.target, "release/bundle/macos"),
  );
  return { bundlePath, stage };
}

async function _inspectReleaseBundleDirectory(
  options: Readonly<{
    bundle: string;
    verifyOptions: Readonly<VerifyReleaseOptions>;
  }>,
): Promise<string[]> {
  const { bundle, verifyOptions } = options;
  const plistResult = await parseAndInspectInfoPlist(
    join(bundle, "Contents/Info.plist"),
  );
  const primaryExecutablePath =
    plistResult.metadata !== undefined
      ? getConfinedBundleExecutablePath({
          bundlePath: bundle,
          executableName: plistResult.metadata.executableName,
        })
      : undefined;
  const bundleFileViolations =
    plistResult.metadata !== undefined
      ? await inspectBundleFiles({
          bundlePath: bundle,
          executableName: plistResult.metadata.executableName,
          bundleIdentifier: plistResult.metadata.bundleIdentifier,
        })
      : [];
  const evidenceViolations = await inspectReleaseEvidence({
    bundlePath: bundle,
    primaryExecutablePath,
    capabilitiesDir: verifyOptions.capabilitiesDir,
    frontendDistDir: verifyOptions.frontendDistDir,
  });
  return [
    ...plistResult.violations,
    ...bundleFileViolations,
    ...evidenceViolations,
  ];
}

/**
 * Fails closed when a macOS release `.app` bundle or its resolved Cargo graph
 * contains any test driver crate, instrumentation marker, test ACL permission,
 * test identifier, development address, password form or operation, or missing
 * evidence.
 *
 * Used by local release-guard checks and desktop verification gates to ensure
 * no driver-bearing build can ever be mislabeled or shipped as a release.
 * `assertNoPasswordSignIn` refuses a password sign-in in driver builds.
 */
export async function verifyRelease(
  bundle: string,
  graph: string,
  options: Readonly<VerifyReleaseOptions> = {},
): Promise<void> {
  const graphViolations = await inspectCargoGraph(graph);
  const isBundleDirectory = await stat(bundle).then(
    (bundleStats) => {
      return bundleStats.isDirectory();
    },
    () => {
      return false;
    },
  );
  const bundleViolations = isBundleDirectory
    ? await _inspectReleaseBundleDirectory({
        bundle,
        verifyOptions: options,
      })
    : [
        `missing release .app bundle directory: ${bundle}`,
        ...(await inspectExternalReleaseInputs(options)),
      ];
  const violations = [...graphViolations, ...bundleViolations];

  if (violations.length > 0) {
    throw new Error(
      `Release guard rejected bundle (${violations.length} violation(s)):\n- ${violations.join("\n- ")}`,
    );
  }
}

/**
 * Builds an unmodified release `.app` from `apps/desktop/src-tauri` using
 * non-routable RFC 2606 stand-in Vite URLs, runs `verifyRelease` against the
 * pristine bundle and Cargo graph, and verifies no driver port opens on launch.
 *
 * Called by `checkDesktop`'s `release-guard` stage;
 * returns `{ bundlePath, executablePath }`.
 */
export async function buildAndVerifyRelease(
  options: Readonly<BuildAndVerifyReleaseOptions>,
): Promise<{ bundlePath: string; executablePath: string }> {
  getMacArchFromTarget(options.target);
  const repoRoot =
    options.repoRoot ??
    resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
  const desktopDir = resolve(repoRoot, "apps/desktop");
  const { bundlePath, stage } = await _buildPristineReleaseBundle({
    desktopDir,
    target: options.target,
  });
  const plistResult = await parseAndInspectInfoPlist(
    join(bundlePath, "Contents/Info.plist"),
  );
  if (plistResult.metadata === undefined) {
    throw new Error(
      `Release bundle Info.plist is incomplete: ${plistResult.violations.join("; ")}`,
    );
  }
  const graphJson = await _readLockedCargoGraph(stage.stageSrcTauriDir);
  await verifyRelease(bundlePath, graphJson);
  const executablePath = join(
    bundlePath,
    "Contents/MacOS",
    plistResult.metadata.executableName,
  );
  await probeNoDriverListener({
    executablePath,
    observationMs: options.observationMs,
  });
  return { bundlePath, executablePath };
}
